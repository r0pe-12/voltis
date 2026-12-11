<?php

use App\Contracts\AssessmentService;
use App\Contracts\Co2Calculator;
use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use App\Exceptions\SourceUnavailable;
use App\Models\Assessment;
use App\Services\Assessment\AssessInputData;
use App\Services\Assessment\AssessmentUnavailable;
use App\Services\Economics\NetMeteringSavingsCalculator;
use App\Support\Horizon;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Illuminate\Validation\ValidationException;
use Mockery\MockInterface;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();
    PvgisFake::up();
});

it('assesses the showcase roof like real-data.json', function () {
    $input = AssessFixtures::input();
    $assessment = app(AssessmentService::class)->assess($input);

    expect($assessment->exists)->toBeTrue()
        ->and($assessment->kwp)->toBe(3.9)
        ->and($assessment->kwh_year)->toBe(4994.0)
        ->and($assessment->kwh_month)->toBe(AssessFixtures::SHOWCASE_KWH_MONTH)
        ->and($assessment->specific_yield)->toBe(1280.4)
        ->and($assessment->horizon_hash)->toBe(Horizon::hash(AssessFixtures::terrain36()))
        ->and($assessment->source_version)->toBe('PVGIS 5.3 PVGIS-SARAH3 2005–2023')
        ->and($assessment->inputs)->toEqual(AssessInputData::toArray($input))
        ->and($assessment->horizon)->toBe(['terrain' => AssessFixtures::terrain36(), 'buildings' => null, 'combined' => AssessFixtures::terrain36()])
        ->and($assessment->roof_geometry['horizon_source_keys'])->toBe(['pvgis'])
        ->and($assessment->rules_fired['regime'])->toBe('net_metering')
        ->and($assessment->rules_fired['pack_eligible'])->toBeTrue()
        ->and($assessment->rules_fired['rules'])->toHaveCount(12)
        ->and($assessment->rules_fired['rules'][0])->toBe([
            'id' => 'R1', 'fired' => true, 'title' => 'Snaga prati godišnju potrošnju',
            'explanation' => '5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.', 'basis' => 'naše zaključivanje iz čl. 68',
        ])
        ->and($assessment->economics['investment'])->toBe(['value' => 5070.0, 'unit' => 'EUR', 'src' => 'param:price_per_kwp'])
        ->and($assessment->economics['savings_year'])->toBe(['value' => 508.23, 'unit' => 'EUR', 'src' => 'voltis'])
        ->and($assessment->economics['payback_years'])->toBe(['value' => 10.0, 'unit' => 'years', 'src' => 'voltis'])
        ->and($assessment->economics['co2_kg_year'])->toBe(['value' => 3691.0, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'])
        ->and($assessment->economics['breakdown']['status'])->toBe('complete')
        ->and($assessment->roof_geometry['max_kwp'])->toBe(['value' => 25.2, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'])
        ->and($assessment->rules_fired['variants'])->toBe([])
        ->and(array_keys($assessment->roof_geometry))->toBe(['area_m2', 'usable_area_m2', 'max_kwp', 'aspect_deg', 'tilt_deg', 'centroid', 'in_montenegro', 'roof_height_m', 'aspect_method', 'horizon_source_keys'])
        ->and(array_keys($assessment->rules_fired))->toBe(['kwp', 'regime', 'pack_eligible', 'rules', 'warnings', 'variants'])
        ->and(array_keys($assessment->economics))->toBe(['investment', 'savings_year', 'payback_years', 'co2_kg_year', 'breakdown', 'source_keys']);

    $query = PvgisFake::query(Http::recorded(fn ($r) => PvgisFake::endpoint($r) === 'PVcalc')->first()[0]);
    expect($query)->toMatchArray(['peakpower' => '1', 'loss' => '14', 'angle' => '30', 'aspect' => '54'])
        ->and($query['userhorizon'])->toStartWith('3.8,4.1,2.8');
});

it('stores the assessment row like the contract', function () {
    $input = AssessFixtures::input();
    $assessment = app(AssessmentService::class)->assess($input);
    $stored = Assessment::query()->findOrFail($assessment->id);
    $roofBlock = $assessment->roof_geometry;

    expect($stored->roof_id)->toBeNull()
        ->and((float) $stored->lat)->toBe($roofBlock['centroid'][0])
        ->and((float) $stored->lng)->toBe($roofBlock['centroid'][1])
        ->and((float) $stored->lat)->toEqualWithDelta(42.432266, 0.000002)
        ->and((float) $stored->lng)->toEqualWithDelta(19.27725, 0.000002)
        ->and(round((float) $stored->tilt_deg, 1))->toBe(30.0)
        ->and(round((float) $stored->aspect_deg, 1))->toBe(54.0)
        ->and(round((float) $stored->kwp, 1))->toBe(3.9)
        ->and(round((float) $stored->kwh_year))->toBe(4994.0)
        ->and(round((float) $stored->specific_yield, 1))->toBe(1280.4)
        ->and($stored->kwh_month)->toBe(AssessFixtures::SHOWCASE_KWH_MONTH)
        ->and($stored->in_montenegro)->toBeTrue()
        ->and($stored->inputs)->toEqual(AssessInputData::toArray($input))
        ->and($stored->roof_geometry)->toEqual($assessment->roof_geometry)
        ->and($stored->roof_geometry['tilt_deg'])->toEqual(['value' => 30.0, 'src' => 'user'])
        ->and($stored->roof_geometry['aspect_deg'])->toEqual(['value' => 54.0, 'src' => 'user'])
        ->and($stored->roof_geometry['roof_height_m'])->toEqual(['value' => 6.0, 'unit' => 'm', 'src' => 'param:assumed_building_height'])
        ->and($stored->roof_geometry['aspect_method'])->toBe('oriented_envelope')
        ->and($stored->horizon)->toEqual(['terrain' => AssessFixtures::terrain36(), 'buildings' => null, 'combined' => AssessFixtures::terrain36()])
        ->and($stored->rules_fired)->toEqual($assessment->rules_fired)
        ->and($stored->rules_fired['kwp'])->toBe(3.9)
        ->and($stored->economics)->toEqual($assessment->economics)
        ->and($stored->economics['source_keys'])->toBe([
            'param:price_per_kwp', 'param:simplified_max_kw', 'param:prosumer_max_kw', 'param:cedis_decision_days',
            'param:nt_share_sunday', 'param:consumption_nt_share', 'param:energy_price_vt', 'param:energy_price_nt',
            'param:network_fee_vt', 'param:network_fee_nt', 'param:network_losses_fee_vt', 'param:network_losses_fee_nt',
            'param:oie_fee', 'param:oie_free_kwh_month', 'param:vat_rate', 'voltis',
        ])
        ->and($stored->economics['breakdown']['kwh'])->toEqual(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 3913.3, 'surplus' => 1079.7])
        ->and($stored->source_version)->toBe('PVGIS 5.3 PVGIS-SARAH3 2005–2023')
        ->and($stored->fetched_at->toIso8601ZuluString())->toBe('2026-12-04T10:45:00Z');
});

it('keeps the power the user chose', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['overrides' => ['kwp' => 5]]));
    $rules = collect($assessment->rules_fired['rules'])->keyBy('id');

    expect($assessment->kwp)->toBe(5.0)
        ->and($assessment->rules_fired['kwp'])->toBe(5.0)
        ->and($assessment->kwh_year)->toBe(6402.0)
        ->and($assessment->economics['investment']['value'])->toBe(6500.0)
        ->and($rules['R2']['explanation'])->toBe('Ne važi: snagu si izabrao sam (5 kWp).')
        ->and($rules['R3']['explanation'])->toBe('Ne važi: snagu si izabrao sam (5 kWp).')
        ->and($assessment->inputs['overrides']['kwp'])->toBe(5.0);
});

it('keeps a chosen power above the connection but withholds the pack', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['overrides' => ['kwp' => 12]]));

    expect($assessment->kwp)->toBe(12.0)
        ->and($assessment->rules_fired['pack_eligible'])->toBeFalse()
        ->and($assessment->rules_fired['warnings'])->toContain('Snaga (12 kW) prelazi priključnu snagu (11 kW): paket dokumenata se ne pravi.');
});

it('refuses consumption too small for a system', function () {
    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input(['consumption' => ['value' => 50]])))
        ->toThrow(function (ValidationException $e) {
            expect($e->errors())->toBe([
                'consumption.value' => ['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.'],
            ]);
        });

    expect(Assessment::count())->toBe(0);
});

it('refuses a bill it cannot convert yet', function () {
    AssessFixtures::setParameter('energy_price_vt', null, true);
    $service = app(AssessmentService::class);

    expect(fn () => $service->assess(AssessFixtures::input([
        'consumption' => ['kind' => 'bill_monthly_eur', 'value' => 50, 'values' => null],
    ])))->toThrow(function (ValidationException $e) {
        expect($e->errors())->toBe([
            'consumption.value' => ['Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.'],
        ]);
    });

    expect(Http::recorded())->toBeEmpty()
        ->and(Assessment::count())->toBe(0);
});

it('refuses zero consumption', function () {
    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input([
        'consumption' => ['kind' => 'kwh_monthly', 'value' => null, 'values' => array_fill(0, 12, 0)],
    ])))->toThrow(function (ValidationException $e) {
        expect($e->errors())->toBe([
            'consumption.value' => ['Potrošnja mora biti veća od 0 kWh godišnje.'],
        ]);
    });

    expect(Http::recorded())->toBeEmpty()
        ->and(PvgisFake::calls('PVcalc'))->toBe(0)
        ->and(PvgisFake::calls('printhorizon'))->toBe(0)
        ->and(Assessment::count())->toBe(0);
});

it('reuses PVGIS answers for the same roof', function () {
    $service = app(AssessmentService::class);

    $service->assess(AssessFixtures::input());
    $service->assess(AssessFixtures::input());

    expect(Assessment::count())->toBe(2)
        ->and(PvgisFake::calls('PVcalc'))->toBe(1)
        ->and(PvgisFake::calls('printhorizon'))->toBe(1);
});

it('hands back the last result when PVGIS is down', function () {
    $first = app(AssessmentService::class)->assess(AssessFixtures::input());

    Cache::flush();
    PvgisFake::down();

    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input()))
        ->toThrow(function (AssessmentUnavailable $e) use ($first) {
            expect($e->lastKnown?->id)->toBe($first->id)
                ->and($e->getPrevious())->toBeInstanceOf(SourceUnavailable::class)
                ->and($e->getMessage())->toBe($e->getPrevious()?->getMessage());
        });

    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input(['connection_kw' => 12])))
        ->toThrow(function (AssessmentUnavailable $e) {
            expect($e->lastKnown)->toBeNull();
        });

    expect(Assessment::count())->toBe(1);
});

it('hands back the newest of several results for the same input', function () {
    app(AssessmentService::class)->assess(AssessFixtures::input());

    $this->travelTo('2026-12-04 11:45:00');
    Cache::flush();
    $newest = app(AssessmentService::class)->assess(AssessFixtures::input());

    Cache::flush();
    PvgisFake::down();

    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input()))
        ->toThrow(function (AssessmentUnavailable $e) use ($newest) {
            expect($e->lastKnown?->id)->toBe($newest->id);
        });

    expect(Assessment::count())->toBe(2);
});

it('hands back the last result when PVGIS fails on the yield only', function () {
    $facingSouth = app(AssessmentService::class)->assess(AssessFixtures::input(['aspect_deg' => 10]));

    Cache::flush();
    app(AssessmentService::class)->assess(AssessFixtures::input());
    PvgisFake::down();

    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input(['aspect_deg' => 10])))
        ->toThrow(function (AssessmentUnavailable $e) use ($facingSouth) {
            expect($e->lastKnown?->id)->toBe($facingSouth->id);
        });

    expect(PvgisFake::calls('printhorizon'))->toBe(2)
        ->and(Assessment::count())->toBe(2);
});

it('values savings with the seeded tariffs, but not outside Montenegro', function () {
    $service = app(AssessmentService::class);

    $showcase = $service->assess(AssessFixtures::input());

    expect($showcase->economics['savings_year']['value'])->toBe(508.23)
        ->and($showcase->economics['payback_years']['value'])->toBe(10.0)
        ->and($showcase->economics['breakdown']['items']['network_losses_fee'])->toBe(57.34);

    $skadar = $service->assess(AssessFixtures::input([
        'polygon' => AssessFixtures::square(42.0683, 19.5126, 10),
        'roof_type' => 'flat',
    ]));

    expect($skadar->in_montenegro)->toBeFalse()
        ->and($skadar->rules_fired['regime'])->toBe('out_of_scope')
        ->and($skadar->kwp)->toBe(3.9)
        ->and($skadar->kwh_year)->toBe(4994.0)
        ->and($skadar->economics)->toBeNull()
        ->and(DB::table('assessments')->where('id', $skadar->id)->value('economics'))->toBeNull();
});

it('hides savings while a tariff waits for a source', function () {
    AssessFixtures::setParameter('vat_rate', 0.21, true);

    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    expect($assessment->economics['savings_year']['value'])->toBeNull()
        ->and($assessment->economics['payback_years']['value'])->toBeNull()
        ->and($assessment->economics['breakdown']['status'])->toBe('awaiting_tariffs')
        ->and($assessment->economics['breakdown']['unconfirmed'])->toBe(['vat_rate'])
        ->and($assessment->economics['investment']['value'])->toBe(5070.0);
});

it('passes monthly consumption to the savings calculator', function () {
    $captured = null;

    $this->mock(SavingsCalculator::class, function (MockInterface $mock) use (&$captured) {
        $mock->shouldReceive('calculate')->andReturnUsing(function (EconomicsInput $in) use (&$captured) {
            $captured = $in;

            return app(NetMeteringSavingsCalculator::class)->calculate($in);
        });
    });

    $monthly = app(AssessmentService::class)->assess(AssessFixtures::input([
        'consumption' => ['kind' => 'kwh_monthly', 'value' => null, 'values' => [...array_fill(0, 6, 600), ...array_fill(0, 6, 200)]],
    ]));

    expect($captured)->toBeInstanceOf(EconomicsInput::class)
        ->and($captured->annualConsumptionKwh)->toBe(4800.0)
        ->and($captured->consumptionKwhMonth)->toBe([600.0, 600.0, 600.0, 600.0, 600.0, 600.0, 200.0, 200.0, 200.0, 200.0, 200.0, 200.0])
        ->and($captured->kwp)->toBe($monthly->kwp)
        ->and($captured->kwhYear)->toBe($monthly->kwh_year)
        ->and($captured->kwhMonth)->toBe($monthly->kwh_month)
        ->and($captured->hasDiscount)->toBeFalse()
        ->and($captured->pricePerKwpOverride)->toBeNull();

    app(AssessmentService::class)->assess(AssessFixtures::input(['overrides' => ['price_per_kwp' => 1100]]));

    expect($captured->consumptionKwhMonth)->toBeNull()
        ->and($captured->annualConsumptionKwh)->toBe(5000.0)
        ->and($captured->pricePerKwpOverride)->toBe(1100.0);
});

it('does not price a roof outside Montenegro', function () {
    $this->mock(SavingsCalculator::class)->shouldNotReceive('calculate');
    $this->mock(Co2Calculator::class)->shouldNotReceive('calculate');

    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input([
        'polygon' => AssessFixtures::square(42.0683, 19.5126, 10),
        'roof_type' => 'flat',
    ]));

    expect($assessment->exists)->toBeTrue()
        ->and(Assessment::count())->toBe(1)
        ->and($assessment->economics)->toBeNull()
        ->and($assessment->rules_fired['pack_eligible'])->toBeFalse();
});

it('offers east and west variants for a roof facing north', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['aspect_deg' => 180]));
    $r6 = collect($assessment->rules_fired['rules'])->firstWhere('id', 'R6');

    expect($r6['fired'])->toBeTrue()
        ->and($assessment->kwh_year)->toBe(4994.0)
        ->and($assessment->rules_fired['variants'])->toBe([
            ['side' => 'istok', 'aspect_deg' => -90.0, 'kwh_year' => ['value' => 7312.0, 'unit' => 'kWh', 'src' => 'param:orientation_yield_east_30']],
            ['side' => 'zapad', 'aspect_deg' => 90.0, 'kwh_year' => ['value' => 7221.0, 'unit' => 'kWh', 'src' => 'param:orientation_yield_west_30']],
        ]);

    AssessFixtures::setParameter('orientation_yield_north_30', null);

    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['aspect_deg' => 180]));

    expect(collect($assessment->rules_fired['rules'])->firstWhere('id', 'R6')['fired'])->toBeTrue()
        ->and($assessment->rules_fired['variants'])->toBe([]);
});

it('offers no variants for a roof facing east or west', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['aspect_deg' => -90]));

    expect(collect($assessment->rules_fired['rules'])->firstWhere('id', 'R6')['fired'])->toBeFalse()
        ->and($assessment->rules_fired['variants'])->toBe([]);
});

it('refuses numbers it cannot compute with before calling any source', function (array $changes, string $field, string $message) {
    $this->mock(SavingsCalculator::class)->shouldNotReceive('calculate');
    $this->mock(Co2Calculator::class)->shouldNotReceive('calculate');

    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input($changes)))
        ->toThrow(function (ValidationException $e) use ($field, $message) {
            expect($e->errors())->toBe([$field => [$message]]);
        });

    expect(Http::recorded())->toBeEmpty()
        ->and(Assessment::count())->toBe(0);
})->with([
    'consumption NaN' => [['consumption' => ['value' => NAN]], 'consumption.value', 'Polje potrošnja mora biti broj.'],
    'consumption INF' => [['consumption' => ['value' => INF]], 'consumption.value', 'Polje potrošnja mora biti broj.'],
    'a monthly consumption INF' => [
        ['consumption' => ['kind' => 'kwh_monthly', 'value' => null, 'values' => [...array_fill(0, 11, 400), INF]]],
        'consumption.values', 'Polje mjesečna potrošnja mora biti broj.',
    ],
    'monthly consumption adding up to INF' => [
        ['consumption' => ['kind' => 'kwh_monthly', 'value' => null, 'values' => array_fill(0, 12, 1e308)]],
        'consumption.values', 'Polje mjesečna potrošnja mora biti broj.',
    ],
    'connection NaN' => [['connection_kw' => NAN], 'connection_kw', 'Polje priključna snaga mora biti broj.'],
    'chosen power INF' => [['overrides' => ['kwp' => INF]], 'overrides.kwp', 'Polje snaga sistema mora biti broj.'],
    'price per kWp INF' => [['overrides' => ['price_per_kwp' => INF]], 'overrides.price_per_kwp', 'Polje cijena po kWp mora biti broj.'],
    'tilt NaN' => [['tilt_deg' => NAN], 'tilt_deg', 'Polje nagib mora biti broj.'],
]);

it('refuses a chosen power whose production is not a finite number', function () {
    $this->mock(SavingsCalculator::class)->shouldNotReceive('calculate');
    $this->mock(Co2Calculator::class)->shouldNotReceive('calculate');

    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input(['overrides' => ['kwp' => 1e308]])))
        ->toThrow(function (ValidationException $e) {
            expect($e->errors())->toBe(['overrides.kwp' => ['Polje snaga sistema mora biti broj.']]);
        });

    expect(Assessment::count())->toBe(0);
});

it('refuses a price per kWp whose investment is not a finite number', function () {
    expect(fn () => app(AssessmentService::class)->assess(AssessFixtures::input(['overrides' => ['price_per_kwp' => 1e308]])))
        ->toThrow(function (ValidationException $e) {
            expect($e->errors())->toBe(['overrides.price_per_kwp' => ['Polje cijena po kWp mora biti broj.']]);
        });

    expect(Assessment::count())->toBe(0);
});
