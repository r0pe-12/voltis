<?php

use App\Services\Rules\Definitions\NetBillingRule;
use App\Services\Rules\Definitions\NetMeteringRule;
use App\Services\Rules\Definitions\PackConnectionRule;
use App\Services\Rules\Definitions\SimplifiedPackRule;
use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

beforeEach(function (): void {
    $this->thresholds = new RuleThresholds(16.0, 50.0, 0.05, 30, 0.38, 0.215, true);
});

it('R4 gives net metering to the showcase roof', function (): void {
    $rule = new NetMeteringRule;
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 3.9)
        ->add(Fact::InMontenegro, true);

    $outcome = $rule->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toEqual(['procedure.simplified' => true, 'regime' => 'net_metering'])
        ->and($outcome->explanation)->toBe('Pojednostavljeni postupak; CEDIS odlučuje u roku od 30 dana.')
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R4')
        ->and($rule->title($this->thresholds))->toBe('Do 16 kW: neto mjerenje')
        ->and($rule->basis())->toBe('čl. 62, 64, 66, 68')
        ->and($rule->requires())->toBe([Fact::FinalKwp, Fact::InMontenegro]);
});

it('R4 includes exactly 16 kW', function (): void {
    $at = (new NetMeteringRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 16.0)
            ->add(Fact::InMontenegro, true),
        $this->thresholds,
    );
    $above = (new NetMeteringRule)->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 16.1)
            ->add(Fact::InMontenegro, true),
        $this->thresholds,
    );

    expect($at->fired)->toBeTrue()
        ->and($above->fired)->toBeFalse()
        ->and($above->facts)->toBe(['procedure.simplified' => false])
        ->and($above->facts)->not->toHaveKey('regime')
        ->and($above->explanation)->toBe('Ne važi: 16,1 kW je više od 16 kW.')
        ->and($above->warnings)->toBe([]);
});

it('R4 does not apply outside Montenegro', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 3.9)
        ->add(Fact::InMontenegro, false);

    $outcome = (new NetMeteringRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['procedure.simplified' => false])
        ->and($outcome->explanation)->toBe('Ne važi: objekat nije u Crnoj Gori, pa crnogorska pravila za kupce-proizvođače ne važe.')
        ->and($outcome->warnings)->toBe(['Objekat nije u Crnoj Gori: Voltis računa po crnogorskim propisima, pa za ovaj objekat nema režima ni paketa.']);
});

it('R4 has nothing to classify without a power', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, null)
        ->add(Fact::InMontenegro, true);

    $outcome = (new NetMeteringRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['procedure.simplified' => false])
        ->and($outcome->explanation)->toBe('Ne važi: nema preporučene snage.')
        ->and($outcome->warnings)->toBe([]);
});

it('R4 reads the threshold from the thresholds object', function (): void {
    $thresholds = new RuleThresholds(20.0, 50.0, 0.05, 30, 0.38, 0.215, true);
    $rule = new NetMeteringRule;
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 18.0)
        ->add(Fact::InMontenegro, true);

    $outcome = $rule->evaluate($memory, $thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($rule->title($thresholds))->toBe('Do 20 kW: neto mjerenje');
});

it('R5 gives net billing between 16 and 50 kW', function (): void {
    $rule = new NetBillingRule;
    $above = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 16.1)
            ->add(Fact::SimplifiedProcedure, false)
            ->add(Fact::InMontenegro, true),
        $this->thresholds,
    );
    $at = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 50.0)
            ->add(Fact::SimplifiedProcedure, false)
            ->add(Fact::InMontenegro, true),
        $this->thresholds,
    );

    expect($above->fired)->toBeTrue()
        ->and($above->facts)->toBe(['regime' => 'net_billing'])
        ->and($above->explanation)->toBe('Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a.')
        ->and($above->warnings)->toBe([])
        ->and($at->fired)->toBeTrue()
        ->and($rule->id())->toBe('R5')
        ->and($rule->title($this->thresholds))->toBe('Od 16 do 50 kW: neto obračun')
        ->and($rule->basis())->toBe('čl. 69')
        ->and($rule->requires())->toBe([Fact::FinalKwp, Fact::SimplifiedProcedure, Fact::InMontenegro]);
});

it('R5 puts more than 50 kW out of scope', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 50.1)
        ->add(Fact::SimplifiedProcedure, false)
        ->add(Fact::InMontenegro, true);

    $outcome = (new NetBillingRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['regime' => 'out_of_scope'])
        ->and($outcome->explanation)->toBe('Ne važi: 50,1 kW je preko 50 kW, van obima Voltisa.')
        ->and($outcome->warnings)->toBe(['Sistem od 50,1 kW je preko 50 kW i van obima Voltisa.']);
});

it('R5 stays quiet under the simplified procedure', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 3.9)
        ->add(Fact::SimplifiedProcedure, true)
        ->add(Fact::InMontenegro, true);

    $outcome = (new NetBillingRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->not->toHaveKey('regime')
        ->and($outcome->facts)->toBe([])
        ->and($outcome->explanation)->toBe('Ne važi: 3,9 kW je do 16 kW.')
        ->and($outcome->warnings)->toBe([]);
});

it('R5 does not apply outside Montenegro', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 20.0)
        ->add(Fact::SimplifiedProcedure, false)
        ->add(Fact::InMontenegro, false);

    $outcome = (new NetBillingRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe([])
        ->and($outcome->explanation)->toBe('Ne važi: objekat nije u Crnoj Gori.')
        ->and($outcome->warnings)->toBe([]);
});

it('R9 accepts a power within the connection', function (): void {
    $rule = new PackConnectionRule;
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 3.9)
        ->add(Fact::ConnectionKw, 11.0);

    $outcome = $rule->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toBe(['pack.connection_ok' => true])
        ->and($outcome->explanation)->toBe('3,9 kW ne prelazi priključnu snagu (11 kW).')
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R9')
        ->and($rule->title($this->thresholds))->toBe('Snaga u granicama priključka')
        ->and($rule->basis())->toBe('čl. 62 st. 1')
        ->and($rule->requires())->toBe([Fact::FinalKwp, Fact::ConnectionKw]);
});

it('R9 refuses the pack above the connection', function (): void {
    $memory = (new WorkingMemory)
        ->add(Fact::FinalKwp, 12.0)
        ->add(Fact::ConnectionKw, 11.0);

    $outcome = (new PackConnectionRule)->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->facts)->toBe(['pack.connection_ok' => false])
        ->and($outcome->explanation)->toBe('12 kW prelazi priključnu snagu (11 kW), pa se paket dokumenata ne pravi.')
        ->and($outcome->warnings)->toBe(['Snaga (12 kW) prelazi priključnu snagu (11 kW): paket dokumenata se ne pravi.']);
});

it('R9 compares the power with the exact connection', function (): void {
    $rule = new PackConnectionRule;
    $within = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 3.6)
            ->add(Fact::ConnectionKw, 3.68),
        $this->thresholds,
    );
    $above = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 3.7)
            ->add(Fact::ConnectionKw, 3.68),
        $this->thresholds,
    );
    $threePhase = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::FinalKwp, 17.2)
            ->add(Fact::ConnectionKw, 17.25),
        $this->thresholds,
    );

    expect($within->fired)->toBeTrue()
        ->and($within->facts)->toBe(['pack.connection_ok' => true])
        ->and($within->explanation)->toBe('3,6 kW ne prelazi priključnu snagu (3,68 kW).')
        ->and($within->warnings)->toBe([])
        ->and($above->fired)->toBeFalse()
        ->and($above->facts)->toBe(['pack.connection_ok' => false])
        ->and($above->explanation)->toBe('3,7 kW prelazi priključnu snagu (3,68 kW), pa se paket dokumenata ne pravi.')
        ->and($above->warnings)->toBe(['Snaga (3,7 kW) prelazi priključnu snagu (3,68 kW): paket dokumenata se ne pravi.'])
        ->and($threePhase->fired)->toBeTrue()
        ->and($threePhase->facts)->toBe(['pack.connection_ok' => true])
        ->and($threePhase->explanation)->toBe('17,2 kW ne prelazi priključnu snagu (17,25 kW).')
        ->and($threePhase->warnings)->toBe([]);
});

it('R10 offers the pack for the showcase roof', function (): void {
    $rule = new SimplifiedPackRule;
    $memory = (new WorkingMemory)
        ->add(Fact::SimplifiedProcedure, true)
        ->add(Fact::InMontenegro, true)
        ->add(Fact::FinalKwp, 3.9);

    $outcome = $rule->evaluate($memory, $this->thresholds);

    expect($outcome->fired)->toBeTrue()
        ->and($outcome->facts)->toBe(['pack.offered' => true])
        ->and($outcome->explanation)->toBe('Snaga je do 16 kW i objekat je u Crnoj Gori.')
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R10')
        ->and($rule->title($this->thresholds))->toBe('Možeš dobiti paket dokumenata')
        ->and($rule->basis())->toBe('čl. 62 st. 4; 153-DEV t. 2')
        ->and($rule->requires())->toBe([Fact::SimplifiedProcedure, Fact::InMontenegro, Fact::FinalKwp]);
});

it('R10 explains the regular procedure above 16 kW', function (): void {
    $rule = new SimplifiedPackRule;
    $regular = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::SimplifiedProcedure, false)
            ->add(Fact::InMontenegro, true)
            ->add(Fact::FinalKwp, 16.1),
        $this->thresholds,
    );
    $abroad = $rule->evaluate(
        (new WorkingMemory)
            ->add(Fact::SimplifiedProcedure, false)
            ->add(Fact::InMontenegro, false)
            ->add(Fact::FinalKwp, 3.9),
        $this->thresholds,
    );

    expect($regular->fired)->toBeFalse()
        ->and($regular->facts)->toBe(['pack.offered' => false])
        ->and($regular->explanation)->toBe('Ne važi: preko 16 kW ide redovni postupak kod CEDIS-a, bez paketa.')
        ->and($regular->warnings)->toBe([])
        ->and($abroad->fired)->toBeFalse()
        ->and($abroad->facts)->toBe(['pack.offered' => false])
        ->and($abroad->explanation)->toBe('Ne važi: objekat nije u Crnoj Gori.')
        ->and($abroad->warnings)->toBe([]);
});
