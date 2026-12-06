<?php

use App\Services\Rules\Definitions\DiscountRule;
use App\Services\Rules\Definitions\OrientationRule;
use App\Services\Rules\Definitions\SharedActionRule;
use App\Services\Rules\Definitions\SharedProsumerRule;
use App\Services\Rules\Definitions\SinglePhaseRule;
use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

beforeEach(function (): void {
    $this->thresholds = new RuleThresholds(16.0, 50.0, 0.05, 30, 0.38, 0.215, true);
});

it('R6 accepts the south-west showcase roof', function (): void {
    $rule = new OrientationRule;

    $outcome = $rule->evaluate((new WorkingMemory)->add(Fact::AspectDeg, 54.0), $this->thresholds);

    expect($outcome->fired)->toBeFalse()
        ->and($outcome->explanation)->toBe('Ne važi: voda gleda 54° od juga (do 90°).')
        ->and($outcome->facts)->toBe([])
        ->and($outcome->warnings)->toBe([])
        ->and($rule->id())->toBe('R6')
        ->and($rule->title($this->thresholds))->toBe('Strana krova je nepovoljna')
        ->and($rule->basis())->toBe('naše pravilo')
        ->and($rule->requires())->toBe([Fact::AspectDeg]);
});

it('R6 does not flag pure east or west', function (): void {
    $orient = fn (float $aspect): RuleOutcome => (new OrientationRule)
        ->evaluate((new WorkingMemory)->add(Fact::AspectDeg, $aspect), $this->thresholds);

    $west = $orient(90.0);
    $east = $orient(-90.0);
    $pastWest = $orient(90.1);

    expect($west->fired)->toBeFalse()
        ->and($west->explanation)->toBe('Ne važi: voda gleda 90° od juga (do 90°).')
        ->and($west->warnings)->toBe([])
        ->and($east->fired)->toBeFalse()
        ->and($east->explanation)->toBe('Ne važi: voda gleda 90° od juga (do 90°).')
        ->and($east->warnings)->toBe([])
        ->and($pastWest->fired)->toBeTrue()
        ->and($pastWest->explanation)->toBe('Voda gleda 90,1° od juga, na zapad: proizvodnja je znatno manja. Uporedi istočnu i zapadnu varijantu.');
});

it('R6 warns about a north-facing roof on both signs', function (): void {
    $orient = fn (float $aspect): RuleOutcome => (new OrientationRule)
        ->evaluate((new WorkingMemory)->add(Fact::AspectDeg, $aspect), $this->thresholds);

    foreach ([180.0, -180.0] as $aspect) {
        $outcome = $orient($aspect);

        expect($outcome->fired)->toBeTrue()
            ->and($outcome->explanation)->toBe('Voda gleda 180° od juga, na sjever: proizvodnja je znatno manja. Uporedi istočnu i zapadnu varijantu.')
            ->and($outcome->facts)->toBe([])
            ->and($outcome->warnings)->toBe(['Krov gleda na sjever (180° od juga): godišnje proizvodi znatno manje nego krov okrenut jugu.']);
    }
});

it('R7 suggests a shared prosumer for an apartment building', function (): void {
    $rule = new SharedProsumerRule;
    $shared = fn (string $type): RuleOutcome => (new SharedProsumerRule)
        ->evaluate((new WorkingMemory)->add(Fact::BuildingType, $type), $this->thresholds);

    $apartments = $shared('apartment_building');

    expect($apartments->fired)->toBeTrue()
        ->and($apartments->facts)->toBe(['building.shared' => true])
        ->and($apartments->explanation)->toBe('Stambena zgrada sa više stanova može da nastupi kao zajednički kupac-proizvođač.')
        ->and($apartments->warnings)->toBe([])
        ->and($rule->id())->toBe('R7')
        ->and($rule->title($this->thresholds))->toBe('Zajednički kupac-proizvođač')
        ->and($rule->basis())->toBe('čl. 71')
        ->and($rule->requires())->toBe([Fact::BuildingType]);

    foreach (['house', 'other'] as $type) {
        $outcome = $shared($type);

        expect($outcome->fired)->toBeFalse()
            ->and($outcome->facts)->toBe(['building.shared' => false])
            ->and($outcome->explanation)->toBe('Ne važi: objekat nije stambena zgrada sa više stanova.')
            ->and($outcome->warnings)->toBe([]);
    }
});

it('R8 uses the EPCG discount and marks it unconfirmed', function (): void {
    $rule = new DiscountRule;
    $discount = fn (bool $has, RuleThresholds $thresholds): RuleOutcome => (new DiscountRule)
        ->evaluate((new WorkingMemory)->add(Fact::HasDiscount, $has), $thresholds);

    $unconfirmed = $discount(true, $this->thresholds);
    $confirmed = $discount(true, new RuleThresholds(16.0, 50.0, 0.05, 30, 0.38, 0.215, false));
    $unknownRate = $discount(true, new RuleThresholds(16.0, 50.0, 0.05, 30, null, 0.215, true));
    $none = $discount(false, $this->thresholds);

    expect($unconfirmed->fired)->toBeTrue()
        ->and($unconfirmed->facts)->toBe(['tariff.discounted' => true])
        ->and($unconfirmed->explanation)->toBe('Ušteda se računa po cijeni sa popustom EPCG (38 % ili 21,5 %, nepotvrđeno).')
        ->and($unconfirmed->warnings)->toBe([])
        ->and($confirmed->fired)->toBeTrue()
        ->and($confirmed->facts)->toBe(['tariff.discounted' => true])
        ->and($confirmed->explanation)->toBe('Ušteda se računa po cijeni sa popustom EPCG (38 % ili 21,5 %).')
        ->and($unknownRate->fired)->toBeTrue()
        ->and($unknownRate->facts)->toBe(['tariff.discounted' => true])
        ->and($unknownRate->explanation)->toBe('Ušteda se računa po cijeni sa popustom EPCG (procenat čeka potvrdu).')
        ->and($none->fired)->toBeFalse()
        ->and($none->facts)->toBe(['tariff.discounted' => false])
        ->and($none->explanation)->toBe('Ne važi: nemaš popust na struju.')
        ->and($none->warnings)->toBe([])
        ->and($rule->id())->toBe('R8')
        ->and($rule->title($this->thresholds))->toBe('Popust na struju')
        ->and($rule->basis())->toBe('EPCG popusti')
        ->and($rule->requires())->toBe([Fact::HasDiscount]);
});

it('R11 warns about a single-phase connection', function (): void {
    $rule = new SinglePhaseRule;
    $phase = fn (int $phases): RuleOutcome => (new SinglePhaseRule)
        ->evaluate((new WorkingMemory)->add(Fact::Phases, $phases), $this->thresholds);

    $single = $phase(1);
    $three = $phase(3);

    expect($single->fired)->toBeTrue()
        ->and($single->explanation)->toBe('Za priključak koji nije trofazni granica je „ekvivalentna snaga“ — provjeri sa CEDIS-om.')
        ->and($single->facts)->toBe([])
        ->and($single->warnings)->toBe(['Monofazni priključak: granicu snage provjeri sa CEDIS-om („ekvivalentna snaga“).'])
        ->and($three->fired)->toBeFalse()
        ->and($three->explanation)->toBe('Ne važi: priključak je trofazni.')
        ->and($three->facts)->toBe([])
        ->and($three->warnings)->toBe([])
        ->and($rule->id())->toBe('R11')
        ->and($rule->title($this->thresholds))->toBe('Monofazni priključak')
        ->and($rule->basis())->toBe('čl. 62 st. 4')
        ->and($rule->requires())->toBe([Fact::Phases]);
});

it('R12 blocks the automatic pack for a shared building', function (): void {
    $rule = new SharedActionRule;
    $action = fn (bool $shared): RuleOutcome => (new SharedActionRule)
        ->evaluate((new WorkingMemory)->add(Fact::SharedBuilding, $shared), $this->thresholds);

    $shared = $action(true);
    $single = $action(false);

    expect($shared->fired)->toBeTrue()
        ->and($shared->facts)->toBe(['pack.blocked_shared' => true])
        ->and($shared->explanation)->toBe('Članovi zajednice potpisuju ugovor i biraju zastupnika; paket dokumenata se ne pravi automatski.')
        ->and($shared->warnings)->toBe([])
        ->and($single->fired)->toBeFalse()
        ->and($single->facts)->toBe(['pack.blocked_shared' => false])
        ->and($single->explanation)->toBe('Ne važi: objekat nije stambena zgrada sa više stanova.')
        ->and($single->warnings)->toBe([])
        ->and($rule->id())->toBe('R12')
        ->and($rule->title($this->thresholds))->toBe('Zajedničko djelovanje u zgradi')
        ->and($rule->basis())->toBe('Pravilnik 3.6.2026, čl. 9, 20–22')
        ->and($rule->requires())->toBe([Fact::SharedBuilding]);
});
