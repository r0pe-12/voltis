<?php

use App\Contracts\Data\Recommendation;
use App\Contracts\Data\RuleInput;
use App\Contracts\Data\RuleResult;
use App\Contracts\ExpertSystem;
use App\Services\Rules\Engine\ForwardChainer;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\ForwardChainingExpertSystem;
use App\Services\Rules\RuleSet;
use App\Services\Rules\RuleThresholds;
use App\Support\Parameters;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
    $this->travelTo('2026-12-04');
});

/**
 * The showcase roof: 5000 kWh a year, 1280,4 kWh per kWp, a roof of at most
 * 25,2 kWp (112 m² × 225 Wp/m² with seed P1), an 11 kW three-phase
 * connection, 54° from south, a house in Montenegro without the discount.
 *
 * @param  array<string, mixed>  $overrides  RuleInput arguments by name
 */
function expertSystemInput(array $overrides = []): RuleInput
{
    return new RuleInput(...array_merge([
        'annualConsumptionKwh' => 5000.0,
        'specificYield' => 1280.4,
        'maxRoofKwp' => 25.2,
        'connectionKw' => 11.0,
        'phases' => 3,
        'aspectDeg' => 54.0,
        'buildingType' => 'house',
        'inMontenegro' => true,
        'hasDiscount' => false,
    ], $overrides));
}

/**
 * @param  array<string, mixed>  $overrides
 */
function expertSystemRecommendation(array $overrides = []): Recommendation
{
    return app(ExpertSystem::class)->evaluate(expertSystemInput($overrides));
}

/**
 * @return array<string, RuleResult>
 */
function expertSystemRules(Recommendation $recommendation): array
{
    return collect($recommendation->rules)->keyBy('id')->all();
}

it('is bound to the expert system contract', function (): void {
    expect(app(ExpertSystem::class))->toBeInstanceOf(ForwardChainingExpertSystem::class);
});

it('recommends 3,9 kWp for the showcase roof like real-data.json', function (): void {
    $recommendation = expertSystemRecommendation();
    $rules = expertSystemRules($recommendation);
    $design = json_decode((string) file_get_contents(base_path('docs/design/data/real-data.json')), true)['recommendation'];
    $designFired = array_column($design['rules'], 'fired', 'id');

    expect($recommendation->kwp)->toBe(3.9)
        ->and($recommendation->regime)->toBe('net_metering')
        ->and($recommendation->packEligible)->toBeTrue()
        ->and($recommendation->warnings)->toBe([])
        ->and(array_column($recommendation->rules, 'id'))->toBe(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12'])
        ->and($design['kwp'])->toBe($recommendation->kwp)
        ->and($design['regime'])->toBe($recommendation->regime)
        ->and($design['pack_eligible'])->toBe($recommendation->packEligible)
        ->and($designFired)->toBe(['R1' => true, 'R2' => false, 'R3' => false, 'R4' => true, 'R6' => false, 'R10' => true, 'R11' => false]);

    foreach ($designFired as $id => $fired) {
        expect($rules[$id]->fired)->toBe($fired, $id);
    }

    expect($rules['R2']->explanation)->toBe('Ne važi: krov prima do 25,2 kWp, a ciljna snaga je 3,9 kWp.')
        ->and($rules['R5']->fired)->toBeFalse()
        ->and($rules['R7']->fired)->toBeFalse()
        ->and($rules['R8']->fired)->toBeFalse()
        ->and($rules['R12']->fired)->toBeFalse()
        ->and($rules['R9']->fired)->toBeTrue()
        ->and($rules['R1']->explanation)->toBe('5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.')
        ->and($rules['R3']->explanation)->toBe('Ne važi: 3,9 kW je manje od priključne snage (11 kW).')
        ->and($rules['R10']->explanation)->toBe('Snaga je do 16 kW i objekat je u Crnoj Gori.');

    $unconfirmed = expertSystemRecommendation(['maxRoofKwp' => null]);

    expect(expertSystemRules($unconfirmed)['R2']->fired)->toBeNull()
        ->and(expertSystemRules($unconfirmed)['R2']->explanation)->toBe('Još ne možemo provjeriti: najveća snaga krova zavisi od dva parametra koja tim nije potvrdio.')
        ->and($unconfirmed->kwp)->toBe(3.9);
});

it('classifies by the rounded power at the 16 kW boundary', function (): void {
    $shown16 = expertSystemRecommendation(['annualConsumptionKwh' => 20050, 'specificYield' => 1250, 'connectionKw' => 17]);
    $shown161 = expertSystemRecommendation(['annualConsumptionKwh' => 20075, 'specificYield' => 1250, 'connectionKw' => 17]);

    expect($shown16->kwp)->toBe(16.0)
        ->and($shown16->regime)->toBe('net_metering')
        ->and($shown16->packEligible)->toBeTrue()
        ->and($shown161->kwp)->toBe(16.1)
        ->and($shown161->regime)->toBe('net_billing')
        ->and($shown161->packEligible)->toBeFalse();
});

it('treats 50 kW as net billing and more as out of scope', function (): void {
    // maxRoofKwp: null keeps the showcase roof (25,2 kWp) from capping the power.
    $at50 = expertSystemRecommendation(['annualConsumptionKwh' => 62500, 'specificYield' => 1250, 'connectionKw' => 60, 'maxRoofKwp' => null]);
    $above50 = expertSystemRecommendation(['annualConsumptionKwh' => 62625, 'specificYield' => 1250, 'connectionKw' => 60, 'maxRoofKwp' => null]);

    expect($at50->kwp)->toBe(50.0)
        ->and($at50->regime)->toBe('net_billing')
        ->and($above50->kwp)->toBe(50.1)
        ->and($above50->regime)->toBe('out_of_scope')
        ->and($above50->warnings)->toBe(['Sistem od 50,1 kW je preko 50 kW i van obima Voltisa.'])
        ->and($above50->packEligible)->toBeFalse();
});

it('caps by the roof and then by the connection', function (): void {
    $recommendation = expertSystemRecommendation(['annualConsumptionKwh' => 30000, 'specificYield' => 1250, 'maxRoofKwp' => 15.3, 'connectionKw' => 11]);
    $rules = expertSystemRules($recommendation);

    expect($recommendation->kwp)->toBe(11.0)
        ->and($rules['R2']->fired)->toBeTrue()
        ->and($rules['R3']->fired)->toBeTrue();
});

it('caps at the connection rounded down, so R9 still makes the pack possible', function (): void {
    // maxRoofKwp: null keeps the showcase roof (25,2 kWp) from capping the power.
    $threePhase = expertSystemRecommendation(['annualConsumptionKwh' => 30000, 'specificYield' => 1250, 'maxRoofKwp' => null, 'connectionKw' => 17.25]);
    $threePhaseRules = expertSystemRules($threePhase);
    $house = expertSystemRecommendation(['connectionKw' => 3.68]);
    $houseRules = expertSystemRules($house);
    $shownAbove = expertSystemRecommendation(['annualConsumptionKwh' => 4575, 'specificYield' => 1250, 'connectionKw' => 3.68]);

    expect($threePhase->kwp)->toBe(17.2)
        ->and($threePhaseRules['R3']->fired)->toBeTrue()
        ->and($threePhaseRules['R3']->explanation)->toBe('24 kW je više od priključne snage (17,25 kW), pa je snaga 17,2 kW.')
        ->and($threePhaseRules['R9']->fired)->toBeTrue()
        ->and($threePhaseRules['R9']->explanation)->toBe('17,2 kW ne prelazi priključnu snagu (17,25 kW).')
        ->and($threePhase->regime)->toBe('net_billing')
        ->and($threePhaseRules['R10']->fired)->toBeFalse()
        ->and($threePhase->packEligible)->toBeFalse()
        ->and($threePhase->warnings)->toBe([])
        ->and($house->kwp)->toBe(3.6)
        ->and($houseRules['R3']->fired)->toBeTrue()
        ->and($houseRules['R3']->explanation)->toBe('3,9 kW je više od priključne snage (3,68 kW), pa je snaga 3,6 kW.')
        ->and($houseRules['R9']->fired)->toBeTrue()
        ->and($houseRules['R9']->explanation)->toBe('3,6 kW ne prelazi priključnu snagu (3,68 kW).')
        ->and($house->regime)->toBe('net_metering')
        ->and($house->packEligible)->toBeTrue()
        ->and($house->warnings)->toBe([])
        ->and($shownAbove->kwp)->toBe(3.6)
        ->and(expertSystemRules($shownAbove)['R3']->explanation)->toBe('3,7 kW je više od priključne snage (3,68 kW), pa je snaga 3,6 kW.')
        ->and($shownAbove->packEligible)->toBeTrue();
});

it('chains R7 into R12 and withholds the pack for an apartment building', function (): void {
    $input = expertSystemInput(['buildingType' => 'apartment_building']);
    $recommendation = app(ExpertSystem::class)->evaluate($input);
    $rules = expertSystemRules($recommendation);

    expect($rules['R7']->fired)->toBeTrue()
        ->and($rules['R10']->fired)->toBeTrue()
        ->and($rules['R12']->fired)->toBeTrue()
        ->and($recommendation->packEligible)->toBeFalse()
        ->and($recommendation->regime)->toBe('net_metering');

    $chain = app(ForwardChainer::class)->run(
        RuleSet::all(),
        WorkingMemory::fromInput($input),
        RuleThresholds::fromParameters(app(Parameters::class)),
    );

    expect($chain->firingOrder)->toContain('R7', 'R12')
        ->and(array_search('R7', $chain->firingOrder, true))->toBeLessThan(array_search('R12', $chain->firingOrder, true));
});

it('computes power but no regime or pack outside Montenegro', function (): void {
    $recommendation = expertSystemRecommendation(['inMontenegro' => false]);

    expect($recommendation->kwp)->toBe(3.9)
        ->and($recommendation->regime)->toBe('out_of_scope')
        ->and($recommendation->packEligible)->toBeFalse()
        ->and($recommendation->warnings)->toBe(['Objekat nije u Crnoj Gori: Voltis računa po crnogorskim propisima, pa za ovaj objekat nema režima ni paketa.']);
});

it('lists warnings in rule order for a north-facing single-phase roof', function (): void {
    $recommendation = expertSystemRecommendation(['aspectDeg' => 180, 'phases' => 1]);

    expect($recommendation->warnings)->toBe([
        'Krov gleda na sjever (180° od juga): godišnje proizvodi znatno manje nego krov okrenut jugu.',
        'Monofazni priključak: granicu snage provjeri sa CEDIS-om („ekvivalentna snaga“).',
    ])
        ->and($recommendation->packEligible)->toBeTrue();
});

it('recommends nothing when consumption is tiny', function (): void {
    $recommendation = expertSystemRecommendation(['annualConsumptionKwh' => 50]);
    $rules = expertSystemRules($recommendation);

    expect($recommendation->kwp)->toBeNull()
        ->and($recommendation->regime)->toBe('out_of_scope')
        ->and($recommendation->packEligible)->toBeFalse()
        ->and($recommendation->warnings)->toBe(['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.'])
        ->and($rules['R3']->explanation)->toBe('Ne važi: preporučena snaga je manja od 0,1 kWp.');

    foreach (['R4', 'R5', 'R9', 'R10'] as $id) {
        expect($rules[$id]->explanation)->toBe('Ne važi: nema preporučene snage.', $id);
    }
});

it('recommends nothing when the connection is below 0,1 kW', function (): void {
    $recommendation = expertSystemRecommendation(['connectionKw' => 0.04]);
    $rules = expertSystemRules($recommendation);

    expect($recommendation->kwp)->toBeNull()
        ->and($recommendation->regime)->toBe('out_of_scope')
        ->and($recommendation->packEligible)->toBeFalse()
        ->and($recommendation->warnings)->toBe(['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.'])
        ->and($rules['R3']->fired)->toBeFalse()
        ->and($rules['R3']->explanation)->toBe('Ne važi: preporučena snaga je manja od 0,1 kWp.');

    foreach (['R4', 'R5', 'R9', 'R10'] as $id) {
        expect($rules[$id]->fired)->toBeFalse($id)
            ->and($rules[$id]->explanation)->toBe('Ne važi: nema preporučene snage.', $id);
    }
});

it('follows a new threshold from parameters', function (): void {
    DB::table('parameters')->insert([
        'key' => 'simplified_max_kw', 'valid_from' => '2026-06-01', 'value' => 20, 'unit' => 'kW',
        'source_label' => 'test', 'needs_source' => false,
    ]);
    Cache::forget('voltis.parameters');

    $recommendation = expertSystemRecommendation(['annualConsumptionKwh' => 22500, 'specificYield' => 1250, 'connectionKw' => 25]);

    expect($recommendation->kwp)->toBe(18.0)
        ->and($recommendation->regime)->toBe('net_metering')
        ->and(expertSystemRules($recommendation)['R4']->title)->toBe('Do 20 kW: neto mjerenje');
});

it('rejects impossible input', function (array $overrides, string $field): void {
    expect(fn () => expertSystemRecommendation($overrides))->toThrow(InvalidArgumentException::class, $field);
})->with([
    'no consumption' => [['annualConsumptionKwh' => 0], 'annualConsumptionKwh'],
    'no specific yield' => [['specificYield' => 0], 'specificYield'],
    'no connection' => [['connectionKw' => 0], 'connectionKw'],
    'negative roof' => [['maxRoofKwp' => -1], 'maxRoofKwp'],
    'two phases' => [['phases' => 2], 'phases'],
    'aspect past north' => [['aspectDeg' => 181], 'aspectDeg'],
    'unknown building' => [['buildingType' => 'castle'], 'buildingType'],
    'infinite consumption' => [['annualConsumptionKwh' => INF], 'annualConsumptionKwh'],
    'specific yield not a number' => [['specificYield' => NAN], 'specificYield'],
    'infinite connection' => [['connectionKw' => INF], 'connectionKw'],
    'roof of zero' => [['maxRoofKwp' => 0], 'maxRoofKwp'],
    'aspect past north on the east' => [['aspectDeg' => -181], 'aspectDeg'],
    'aspect not a number' => [['aspectDeg' => NAN], 'aspectDeg'],
    'chosen power of zero' => [['kwpOverride' => 0], 'kwpOverride'],
    'infinite chosen power' => [['kwpOverride' => INF], 'kwpOverride'],
]);

it('names the first invalid field', function (): void {
    expect(fn () => expertSystemRecommendation(['specificYield' => 0, 'phases' => 2]))
        ->toThrow(function (InvalidArgumentException $e): void {
            expect($e->getMessage())->toContain('specificYield')
                ->not->toContain('phases');
        });
});

it('keeps the chosen power and refuses the pack above the connection', function (): void {
    $recommendation = expertSystemRecommendation(['kwpOverride' => 12]);
    $rules = expertSystemRules($recommendation);

    expect($recommendation->kwp)->toBe(12.0)
        ->and($recommendation->regime)->toBe('net_metering')
        ->and($rules['R2']->explanation)->toBe('Ne važi: snagu si izabrao sam (12 kWp).')
        ->and($rules['R3']->explanation)->toBe('Ne važi: snagu si izabrao sam (12 kWp).')
        ->and($rules['R9']->fired)->toBeFalse()
        ->and($recommendation->packEligible)->toBeFalse()
        ->and($recommendation->warnings)->toBe(['Snaga (12 kW) prelazi priključnu snagu (11 kW): paket dokumenata se ne pravi.']);
});

it('keeps a chosen power above the roof maximum', function (): void {
    $recommendation = expertSystemRecommendation(['kwpOverride' => 20, 'maxRoofKwp' => 15.3, 'connectionKw' => 25]);
    $rules = expertSystemRules($recommendation);

    expect($recommendation->kwp)->toBe(20.0)
        ->and($rules['R2']->fired)->toBeFalse()
        ->and($rules['R2']->explanation)->toBe('Ne važi: snagu si izabrao sam (20 kWp).')
        ->and($rules['R3']->fired)->toBeFalse()
        ->and($rules['R3']->explanation)->toBe('Ne važi: snagu si izabrao sam (20 kWp).')
        ->and($rules['R5']->fired)->toBeTrue()
        ->and($recommendation->regime)->toBe('net_billing')
        ->and($rules['R9']->fired)->toBeTrue()
        ->and($rules['R9']->explanation)->toBe('20 kW ne prelazi priključnu snagu (25 kW).')
        ->and($rules['R10']->fired)->toBeFalse()
        ->and($recommendation->packEligible)->toBeFalse()
        ->and($recommendation->warnings)->toBe([]);
});
