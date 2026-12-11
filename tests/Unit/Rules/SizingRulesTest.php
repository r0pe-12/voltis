<?php

use App\Services\Rules\Definitions\ConnectionLimitRule;
use App\Services\Rules\Definitions\PackConnectionRule;
use App\Services\Rules\Definitions\RoofLimitRule;
use App\Services\Rules\Definitions\TargetPowerRule;
use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

beforeEach(function (): void {
    $this->thresholds = new RuleThresholds(16.0, 50.0, 0.05, 30, 0.38, 0.215, true);
});

it('R1 sizes the showcase roof from consumption', function (): void {
    $rule = new TargetPowerRule;
    $memory = (new WorkingMemory)
        ->add(Fact::ConsumptionKwh, 5000.0)
        ->add(Fact::SpecificYield, 1280.4);

    $outcome = $rule->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and(array_keys($outcome->facts))->toBe(['kwp.target'])
        ->and($outcome->facts['kwp.target'])->toEqualWithDelta(3.905, 0.001)
        ->and($outcome->explanation)->toBe('5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.')
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R1')
        ->and($rule->title($this->thresholds))->toBe('Snaga prati godišnju potrošnju')
        ->and($rule->basis())->toBe('naše zaključivanje iz čl. 68')
        ->and($rule->requires())->toBe([Fact::ConsumptionKwh, Fact::SpecificYield]);
});

it('R2 waits for unconfirmed roof parameters', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::TargetKwp, 3.905)
        ->add(Fact::MaxRoofKwp, null)
        ->add(Fact::KwpOverride, null);

    $outcome = (new RoofLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeNull()
        ->and($outcome->facts)->toBe(['kwp.after_roof' => 3.905])
        ->and($outcome->explanation)->toBe('Još ne možemo provjeriti: najveća snaga krova zavisi od dva parametra koja tim nije potvrdio.')
        ->and($outcome->warnings)->toBe([]);
});

it('R2 caps the power at the roof maximum', function (): void {
    $rule = new RoofLimitRule;
    $memory = (new WorkingMemory)
        ->add(Fact::TargetKwp, 20.0)
        ->add(Fact::MaxRoofKwp, 15.3)
        ->add(Fact::KwpOverride, null);

    $outcome = $rule->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toBe(['kwp.after_roof' => 15.3])
        ->and($outcome->explanation)->toBe('Krov prima najviše 15,3 kWp, manje od ciljnih 20 kWp, pa je snaga 15,3 kWp.')
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R2')
        ->and($rule->title($this->thresholds))->toBe('Krov ograničava snagu')
        ->and($rule->basis())->toBe('geometrija')
        ->and($rule->requires())->toBe([Fact::TargetKwp, Fact::MaxRoofKwp, Fact::KwpOverride]);
});

it('R2 keeps a target that fits the roof', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::TargetKwp, 3.905)
        ->add(Fact::MaxRoofKwp, 15.3)
        ->add(Fact::KwpOverride, null);

    $outcome = (new RoofLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.after_roof' => 3.905])
        ->and($outcome->explanation)->toBe('Ne važi: krov prima do 15,3 kWp, a ciljna snaga je 3,9 kWp.');
});

it('R2 keeps a chosen power above the roof maximum', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::TargetKwp, 3.905)
        ->add(Fact::MaxRoofKwp, 15.3)
        ->add(Fact::KwpOverride, 20.0);

    $outcome = (new RoofLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.after_roof' => 20.0])
        ->and($outcome->explanation)->toBe('Ne važi: snagu si izabrao sam (20 kWp).')
        ->and($outcome->warnings)->toBe([]);
});

it('R3 keeps the showcase power below the connection', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 3.905)
        ->add(Fact::ConnectionKw, 11.0)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.final' => 3.9])
        ->and($outcome->explanation)->toBe('Ne važi: 3,9 kW je manje od priključne snage (11 kW).')
        ->and($outcome->warnings)->toBe([]);
});

it('R3 caps the power at the connection', function (): void {
    $rule = new ConnectionLimitRule;
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 15.3)
        ->add(Fact::ConnectionKw, 11.0)
        ->add(Fact::KwpOverride, null);

    $outcome = $rule->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toBe(['kwp.final' => 11.0])
        ->and($outcome->explanation)->toBe('15,3 kW je više od priključne snage (11 kW), pa je snaga 11 kW.')
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R3')
        ->and($rule->title($this->thresholds))->toBe('Priključna snaga ograničava')
        ->and($rule->basis())->toBe('Zakon o OIE čl. 62 st. 1')
        ->and($rule->requires())->toBe([Fact::KwpAfterRoof, Fact::ConnectionKw, Fact::KwpOverride]);
});

it('R3 caps the power at the connection rounded down to 0,1 kW', function (): void {
    $rule = new ConnectionLimitRule;
    $house = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::KwpAfterRoof, 3.9)
            ->add(Fact::ConnectionKw, 3.68)
            ->add(Fact::KwpOverride, null),
        $this->thresholds,
    );
    $threePhase = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::KwpAfterRoof, 20.0)
            ->add(Fact::ConnectionKw, 17.25)
            ->add(Fact::KwpOverride, null),
        $this->thresholds,
    );

    expect($house->fired)->toBeTrue()
        ->and($house->facts)->toBe(['kwp.final' => 3.6])
        ->and($house->explanation)->toBe('3,9 kW je više od priključne snage (3,68 kW), pa je snaga 3,6 kW.')
        ->and($house->warnings)->toBe([])
        ->and($threePhase->fired)->toBeTrue()
        ->and($threePhase->facts)->toBe(['kwp.final' => 17.2])
        ->and($threePhase->explanation)->toBe('20 kW je više od priključne snage (17,25 kW), pa je snaga 17,2 kW.')
        ->and($threePhase->warnings)->toBe([]);
});

it('R3 caps a power that is shown above the connection', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 3.66)
        ->add(Fact::ConnectionKw, 3.68)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toBe(['kwp.final' => 3.6])
        ->and($outcome->explanation)->toBe('3,7 kW je više od priključne snage (3,68 kW), pa je snaga 3,6 kW.')
        ->and($outcome->warnings)->toBe([]);
});

it('R3 compares the shown power with the connection', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 10.96)
        ->add(Fact::ConnectionKw, 11.0)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.final' => 11.0])
        ->and($outcome->explanation)->toBe('Ne važi: 11 kW je jednako priključnoj snazi (11 kW).')
        ->and($outcome->warnings)->toBe([]);
});

it('R3 rounds the connection down to 0,1 kW, never above it, so R9 accepts the cap', function (float $connection, float $cap): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 50.0)
        ->add(Fact::ConnectionKw, $connection)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);
    $pack = (new PackConnectionRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, $outcome->facts['kwp.final'])
            ->add(Fact::ConnectionKw, $connection),
        $this->thresholds,
    );

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts['kwp.final'])->toBe($cap)
        ->and($pack->fired)->toBeTrue()
        ->and($pack->facts)->toBe(['pack.connection_ok' => true]);
})->with([
    '3,68 kW' => [3.68, 3.6],
    '17,25 kW' => [17.25, 17.2],
    '11,04 kW' => [11.04, 11.0],
    '6,9 kW' => [6.9, 6.9],
    '22 kW' => [22.0, 22.0],
    '0,1 kW' => [0.1, 0.1],
    'a hair below 0,8 kW (0.7 + 0.1 in floats)' => [0.7 + 0.1, 0.7],
    'a hair below 3,7 kW' => [3.69999999999, 3.6],
]);

it('R3 refuses a power when the connection is below 0,1 kW', function (float $connection): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 3.905)
        ->add(Fact::ConnectionKw, $connection)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.final' => null])
        ->and($outcome->explanation)->toBe('Ne važi: preporučena snaga je manja od 0,1 kWp.')
        ->and($outcome->warnings)->toBe(['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.']);
})->with([
    '0,04 kW' => [0.04],
    '0,05 kW, which would round up to 0,1 kW' => [0.05],
    '0,099 kW, which would round up to 0,1 kW' => [0.099],
]);

it('R3 caps the power at a connection of exactly 0,1 kW', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 3.905)
        ->add(Fact::ConnectionKw, 0.1)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toBe(['kwp.final' => 0.1])
        ->and($outcome->explanation)->toBe('3,9 kW je više od priključne snage (0,1 kW), pa je snaga 0,1 kW.')
        ->and($outcome->warnings)->toBe([]);
});

it('R3 treats equal power as not exceeding the connection', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 11.0)
        ->add(Fact::ConnectionKw, 11.0)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.final' => 11.0])
        ->and($outcome->explanation)->toBe('Ne važi: 11 kW je jednako priključnoj snazi (11 kW).');
});

it('R3 rounds the final power to 0,1 kWp', function (): void {
    $down = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 16.04)
        ->add(Fact::ConnectionKw, 17.0)
        ->add(Fact::KwpOverride, null);
    $up = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 16.06)
        ->add(Fact::ConnectionKw, 17.0)
        ->add(Fact::KwpOverride, null);

    expect((new ConnectionLimitRule)->evaluate($down, $this->thresholds)->facts['kwp.final'])->toBe(16.0)
        ->and((new ConnectionLimitRule)->evaluate($up, $this->thresholds)->facts['kwp.final'])->toBe(16.1);
});

it('R3 shows the same rounded power it stores', function (): void {
    $recommended = (new ConnectionLimitRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::KwpAfterRoof, 16.05)
            ->add(Fact::ConnectionKw, 17.0)
            ->add(Fact::KwpOverride, null),
        $this->thresholds,
    );
    $chosen = (new ConnectionLimitRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::KwpAfterRoof, 16.05)
            ->add(Fact::ConnectionKw, 17.0)
            ->add(Fact::KwpOverride, 16.05),
        $this->thresholds,
    );

    expect($recommended->facts)->toBe(['kwp.final' => 16.1])
        ->and($recommended->explanation)->toBe('Ne važi: 16,1 kW je manje od priključne snage (17 kW).')
        ->and($chosen->facts)->toBe(['kwp.final' => 16.1])
        ->and($chosen->explanation)->toBe('Ne važi: snagu si izabrao sam (16,1 kWp).');
});

it('R3 refuses a power below 0,1 kWp', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 0.039)
        ->add(Fact::ConnectionKw, 11.0)
        ->add(Fact::KwpOverride, null);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.final' => null])
        ->and($outcome->explanation)->toBe('Ne važi: preporučena snaga je manja od 0,1 kWp.')
        ->and($outcome->warnings)->toBe(['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.']);
});

it('R2 and R3 keep the power the user chose', function (): void {
    $roof = (new RoofLimitRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::TargetKwp, 3.905)
            ->add(Fact::MaxRoofKwp, 15.3)
            ->add(Fact::KwpOverride, 12.0),
        $this->thresholds,
    );
    $connection = (new ConnectionLimitRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::KwpAfterRoof, $roof->facts['kwp.after_roof'])
            ->add(Fact::ConnectionKw, 11.0)
            ->add(Fact::KwpOverride, 12.0),
        $this->thresholds,
    );

    expect($roof->fired)->toBeFalse()
        ->and($roof->facts)->toBe(['kwp.after_roof' => 12.0])
        ->and($roof->explanation)->toBe('Ne važi: snagu si izabrao sam (12 kWp).')
        ->and($connection->fired)->toBeFalse()
        ->and($connection->facts)->toBe(['kwp.final' => 12.0])
        ->and($connection->explanation)->toBe('Ne važi: snagu si izabrao sam (12 kWp).')
        ->and($connection->warnings)->toBe([]);
});

it('R3 refuses a chosen power below 0,1 kWp', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::KwpAfterRoof, 0.04)
        ->add(Fact::ConnectionKw, 11.0)
        ->add(Fact::KwpOverride, 0.04);

    $outcome = (new ConnectionLimitRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['kwp.final' => null])
        ->and($outcome->explanation)->toBe('Ne važi: preporučena snaga je manja od 0,1 kWp.')
        ->and($outcome->warnings)->toBe(['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.']);
});
