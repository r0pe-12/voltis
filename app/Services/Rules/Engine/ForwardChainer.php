<?php

namespace App\Services\Rules\Engine;

use App\Contracts\Data\RuleResult;
use App\Services\Rules\RuleThresholds;

/**
 * Forward chaining over an agenda: the first ready rule in the given order is
 * evaluated, its facts are added to the memory, and the agenda is checked
 * again. Every rule runs at most once; a rule that never becomes ready is
 * reported as not checked.
 */
final class ForwardChainer
{
    private const string NOT_CHECKED = 'Nije provjereno: nedostaju podaci.';

    /**
     * Runs on a copy of the memory; the memory passed in stays unchanged.
     *
     * @param  list<Rule>  $rules
     */
    public function run(array $rules, WorkingMemory $memory, RuleThresholds $thresholds): ChainResult
    {
        $memory = clone $memory;

        /** @var array<int, RuleResult> $evaluated */
        $evaluated = [];
        $firingOrder = [];
        $warnings = [];

        while (($index = $this->firstReady($rules, $evaluated, $memory)) !== null) {
            $rule = $rules[$index];
            $outcome = $rule->evaluate($memory, $thresholds);

            foreach ($outcome->facts as $fact => $value) {
                $memory->add(Fact::from($fact), $value);
            }

            array_push($warnings, ...$outcome->warnings);
            $firingOrder[] = $rule->id();
            $evaluated[$index] = new RuleResult(
                $rule->id(),
                $outcome->fired,
                $rule->title($thresholds),
                $outcome->explanation,
                $rule->basis(),
            );
        }

        $results = [];

        foreach ($rules as $index => $rule) {
            $results[] = $evaluated[$index] ?? new RuleResult(
                $rule->id(),
                null,
                $rule->title($thresholds),
                self::NOT_CHECKED,
                $rule->basis(),
            );
        }

        return new ChainResult($results, $firingOrder, $warnings, $memory);
    }

    /**
     * Index of the first rule not yet evaluated whose required facts are all
     * known, or null when no rule is ready.
     *
     * @param  list<Rule>  $rules
     * @param  array<int, RuleResult>  $evaluated
     */
    private function firstReady(array $rules, array $evaluated, WorkingMemory $memory): ?int
    {
        foreach ($rules as $index => $rule) {
            if (isset($evaluated[$index])) {
                continue;
            }

            foreach ($rule->requires() as $fact) {
                if (! $memory->has($fact)) {
                    continue 2;
                }
            }

            return $index;
        }

        return null;
    }
}
