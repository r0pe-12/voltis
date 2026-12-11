<?php

use App\Contracts\Data\RuleInput;
use App\Contracts\Data\RuleResult;
use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\ForwardChainer;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

if (! function_exists('fakeChainRule')) {
    /**
     * A rule that needs the given facts, counts its evaluations and returns a
     * fixed outcome.
     *
     * @param  list<Fact>  $requires
     * @param  array<string, mixed>  $facts
     * @param  list<string>  $warnings
     */
    function fakeChainRule(string $id, array $requires, array $facts = [], array $warnings = [], ?bool $fired = true): Rule
    {
        return new class($id, $requires, $facts, $warnings, $fired) implements Rule
        {
            public int $calls = 0;

            /**
             * @param  list<Fact>  $requires
             * @param  array<string, mixed>  $facts
             * @param  list<string>  $warnings
             */
            public function __construct(
                private string $id,
                private array $requires,
                private array $facts,
                private array $warnings,
                private ?bool $fired,
            ) {}

            public function id(): string
            {
                return $this->id;
            }

            public function title(RuleThresholds $thresholds): string
            {
                return "T-{$this->id}";
            }

            public function basis(): string
            {
                return "B-{$this->id}";
            }

            public function requires(): array
            {
                return $this->requires;
            }

            public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
            {
                $this->calls++;

                return new RuleOutcome($this->fired, "E-{$this->id}", $this->facts, $this->warnings);
            }
        };
    }
}

beforeEach(function (): void {
    $this->thresholds = new RuleThresholds(16.0, 50.0, 0.05, 30, 0.38, 0.215, true);
    $this->memory = WorkingMemory::fromInput(new RuleInput(
        annualConsumptionKwh: 5000,
        specificYield: 1280.4,
        maxRoofKwp: null,
        connectionKw: 11,
        phases: 3,
        aspectDeg: 54,
        buildingType: 'house',
        inMontenegro: true,
        hasDiscount: false,
    ));
});

it('fires a rule only after the facts it requires exist', function (): void {
    $rules = [
        fakeChainRule('B', [Fact::TargetKwp]),
        fakeChainRule('A', [Fact::ConsumptionKwh], facts: [Fact::TargetKwp->value => 3.9]),
    ];

    $result = (new ForwardChainer)->run($rules, $this->memory, $this->thresholds);

    expect($result->firingOrder)->toBe(['A', 'B'])
        ->and(array_map(fn (RuleResult $rule) => $rule->id, $result->results))->toBe(['B', 'A'])
        ->and($result->results[0]->fired)->toBeTrue()
        ->and($result->results[0]->explanation)->toBe('E-B')
        ->and($result->memory->get(Fact::TargetKwp))->toBe(3.9);
});

it('prefers the earlier rule when several are ready', function (): void {
    $rules = [
        fakeChainRule('first', [Fact::ConsumptionKwh]),
        fakeChainRule('second', [Fact::SpecificYield]),
    ];

    $result = (new ForwardChainer)->run($rules, $this->memory, $this->thresholds);

    expect($result->firingOrder)->toBe(['first', 'second']);
});

it('runs each rule exactly once', function (): void {
    $rules = [
        fakeChainRule('A', [Fact::ConsumptionKwh], facts: [Fact::TargetKwp->value => 3.9]),
        fakeChainRule('B', [Fact::TargetKwp], facts: [Fact::FinalKwp->value => 3.9]),
        fakeChainRule('C', [Fact::ConsumptionKwh]),
    ];

    $result = (new ForwardChainer)->run($rules, $this->memory, $this->thresholds);

    expect(array_map(fn (Rule $rule) => $rule->calls, $rules))->toBe([1, 1, 1])
        ->and($result->firingOrder)->toBe(['A', 'B', 'C']);
});

it('marks rules that never become ready as not checked', function (): void {
    $rules = [fakeChainRule('X', [Fact::Regime])];

    $result = (new ForwardChainer)->run($rules, $this->memory, $this->thresholds);

    expect($result->results)->toHaveCount(1)
        ->and($result->results[0]->id)->toBe('X')
        ->and($result->results[0]->fired)->toBeNull()
        ->and($result->results[0]->explanation)->toBe('Nije provjereno: nedostaju podaci.')
        ->and($result->results[0]->title)->toBe('T-X')
        ->and($result->results[0]->basis)->toBe('B-X')
        ->and($result->firingOrder)->toBe([])
        ->and($rules[0]->calls)->toBe(0);
});

it('collects warnings in firing order', function (): void {
    $rules = [
        fakeChainRule('B', [Fact::TargetKwp], warnings: ['w-B']),
        fakeChainRule('A', [Fact::ConsumptionKwh], facts: [Fact::TargetKwp->value => 3.9], warnings: ['w-A']),
    ];

    $result = (new ForwardChainer)->run($rules, $this->memory, $this->thresholds);

    expect($result->warnings)->toBe(['w-A', 'w-B']);
});
