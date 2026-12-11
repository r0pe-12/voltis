<?php

use App\Models\Assessment;
use App\Services\Assessment\AssessmentMessages;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Sleep;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();
    PvgisFake::up();
});

it('answers a drawn showcase roof', function () {
    $response = $this->postJson(route('api.assess'), AssessFixtures::request());

    $response->assertOk();

    $sources = $response->json('sources');

    expect($response->json('production.kwp'))->toBe(['value' => 3.9, 'src' => 'rules'])
        ->and($response->json('production.kwh_year.value'))->toBe(4994.0)
        ->and($response->json('production.specific_yield.value'))->toBe(1280.4)
        ->and($response->json('roof.area_m2.src'))->toBe('user')
        ->and($response->json('roof.aspect_deg'))->toBe(['value' => 54.0, 'src' => 'user'])
        ->and($response->json('recommendation.pack_eligible'))->toBeTrue()
        ->and($response->json('economics.co2_kg_year.value'))->toBe(3691.0)
        ->and($response->json('economics.savings_year.value'))->toBe(508.23)
        ->and($sources)->toHaveKeys([
            'pvgis', 'user', 'rules', 'voltis', 'param:price_per_kwp', 'param:emission_factor_ifi',
            'param:usable_factor', 'param:panel_wp_per_m2', 'param:assumed_building_height',
            'param:network_losses_fee_vt', 'param:network_losses_fee_nt',
        ])
        ->and($sources['param:price_per_kwp']['needs_source'])->toBeFalse()
        ->and($sources['param:assumed_building_height']['needs_source'])->toBeTrue()
        ->and($sources['pvgis']['date'])->toBe('2026-12-04')
        ->and($response->json('stale'))->toBeFalse()
        ->and($response->json('fetched_at'))->toBe('2026-12-04T10:45:00Z')
        ->and($response->json('inputs'))->toEqual(AssessFixtures::request());
});

it('answers the contract request for an eMapa building with its outline', function () {
    AssessFixtures::insertShowcaseEmapa();

    $response = $this->postJson(route('api.assess'), AssessFixtures::contractRequest());

    $response->assertOk();
    expectMatchesContract($response, 'assess.json');

    expect($response->json('inputs'))->toEqual(AssessFixtures::contractRequest())
        ->and($response->json('roof.area_m2'))->toBe(['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa'])
        ->and($response->json('roof.aspect_deg'))->toBe(['value' => 55.0, 'src' => 'voltis'])
        ->and($response->json('roof.tilt_deg'))->toBe(['value' => 30.0, 'src' => 'param:default_tilt_sloped'])
        ->and($response->json('recommendation.variants'))->toBe([])
        ->and($response->json('production.kwh_year.value'))->toBe(4994.0)
        ->and($response->json('sources'))->toHaveKeys(['emapa', 'param:default_tilt_sloped'])
        ->and($response->json('sources'))->not->toHaveKey('user');
});

it('answers a sent outline of an Overture building', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), null, null, null);

    $response = $this->postJson(route('api.assess'), AssessFixtures::request(['building_id' => 'ovt-1']));

    $response->assertOk();

    expect($response->json('roof.area_m2.src'))->toBe('overture')
        ->and($response->json('inputs.building_id'))->toBe('ovt-1')
        ->and($response->json('inputs.polygon'))->toEqual(AssessFixtures::showcasePolygon());
});

it('rejects a sent outline that misses the Overture building', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), null, null, null);

    $response = $this->postJson(route('api.assess'), AssessFixtures::request([
        'polygon' => AssessFixtures::square(42.44, 19.26, 8),
        'building_id' => 'ovt-1',
    ]));

    $response->assertUnprocessable()
        ->assertJsonValidationErrors(['polygon' => AssessmentMessages::INVALID_OUTLINE]);

    expect(PvgisFake::calls('printhorizon'))->toBe(0)
        ->and(PvgisFake::calls('PVcalc'))->toBe(0)
        ->and(PvgisFake::calls('optimal'))->toBe(0);
});

it('returns no economics for a roof outside Montenegro', function () {
    $response = $this->postJson(route('api.assess'), AssessFixtures::request([
        'polygon' => AssessFixtures::square(42.0683, 19.5126, 10),
        'roof_type' => 'flat',
    ]));

    $response->assertOk();

    expect($response->json('economics'))->toBeNull()
        ->and($response->json('recommendation.regime'))->toBe('out_of_scope')
        ->and($response->json('production.kwh_year.value'))->toBe(4994.0)
        ->and($response->json('sources'))->not->toHaveKey('param:price_per_kwp')
        ->and($response->json('sources'))->not->toHaveKey('param:emission_factor_ifi');
});

it('marks the chosen power as the user\'s', function () {
    $response = $this->postJson(route('api.assess'), AssessFixtures::request(['overrides' => ['kwp' => 5]]));

    $response->assertOk();

    expect($response->json('production.kwp'))->toBe(['value' => 5.0, 'src' => 'user']);
});

it('refuses consumption too small for a system', function () {
    $response = $this->postJson(route('api.assess'), AssessFixtures::request(['consumption' => ['value' => 50]]));

    $response->assertUnprocessable();

    expect($response->json('errors')['consumption.value'])->toBe([AssessmentMessages::NO_RECOMMENDED_POWER])
        ->and(Assessment::count())->toBe(0);
});

it('rejects invalid requests', function (array $changes, string $field, ?string $message = null) {
    $response = $this->postJson(route('api.assess'), AssessFixtures::request($changes));

    $response->assertUnprocessable()
        ->assertJsonValidationErrors($message === null ? [$field] : [$field => $message]);

    expect(PvgisFake::calls('printhorizon'))->toBe(0)
        ->and(PvgisFake::calls('PVcalc'))->toBe(0)
        ->and(PvgisFake::calls('optimal'))->toBe(0);
})->with([
    'no roof type' => [['roof_type' => null], 'roof_type', 'Polje tip krova je obavezno.'],
    'unknown roof type' => [['roof_type' => 'hip'], 'roof_type'],
    'tilt above 90' => [['tilt_deg' => 91], 'tilt_deg'],
    'aspect above 180' => [['aspect_deg' => 181], 'aspect_deg'],
    'two phases' => [['phases' => 2], 'phases'],
    'unknown consumption kind' => [['consumption' => ['kind' => 'kwh_week']], 'consumption.kind'],
    'eleven monthly values' => [
        ['consumption' => ['kind' => 'kwh_monthly', 'value' => null, 'values' => array_fill(0, 11, 400)]],
        'consumption.values',
    ],
    'usable factor above 1' => [['overrides' => ['usable_factor' => 1.5]], 'overrides.usable_factor'],
    'no outline and no building' => [['polygon' => null], 'polygon'],
    'unknown building' => [['polygon' => null, 'building_id' => 'nema'], 'building_id'],
    'outline of two points' => [
        ['polygon' => ['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.26, 42.44]]]]],
        'polygon',
        AssessmentMessages::INVALID_OUTLINE,
    ],
    'bill that cannot be converted yet' => [
        function (): array {
            AssessFixtures::setParameter('energy_price_vt', null, true);

            return ['consumption' => ['kind' => 'bill_monthly_eur', 'value' => 50, 'values' => null]];
        },
        'consumption.value',
        AssessmentMessages::CONSUMPTION_NOT_CONVERTIBLE,
    ],
    'connection with three decimals' => [['connection_kw' => 11.125], 'connection_kw'],
    'outline point above latitude 90' => [
        ['polygon' => ['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 91.0], [19.2601, 42.44], [19.26, 42.44]]]]],
        'polygon',
        AssessmentMessages::INVALID_OUTLINE,
    ],
    'outline outside the import box' => [['polygon' => AssessFixtures::square(44.8, 20.46, 8)], 'polygon', AssessmentMessages::INVALID_OUTLINE],
    'outline with a broken position' => [
        ['polygon' => ['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], ['x', 'y'], [19.2601, 42.4401], [19.26, 42.44]]]]],
        'polygon',
        AssessmentMessages::INVALID_OUTLINE,
    ],
    'outline with too many rings' => [
        ['polygon' => ['type' => 'Polygon', 'coordinates' => array_fill(0, 51, AssessFixtures::square(42.43226, 19.27724, 8)['coordinates'][0])]],
        'polygon',
        AssessmentMessages::INVALID_OUTLINE,
    ],
    'outline ring with too many points' => [
        ['polygon' => ['type' => 'Polygon', 'coordinates' => [array_fill(0, 1001, [19.27724, 42.43226])]]],
        'polygon',
        AssessmentMessages::INVALID_OUTLINE,
    ],
]);

it('rejects numbers that are not finite', function (string $field) {
    $body = AssessFixtures::request();
    data_set($body, $field, '__not_finite__');

    $response = $this->call(
        'POST',
        route('api.assess'),
        server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
        content: str_replace('"__not_finite__"', '1e400', json_encode($body, JSON_THROW_ON_ERROR)),
    );

    $response->assertUnprocessable()->assertJsonValidationErrors([$field]);

    expect(PvgisFake::calls('PVcalc'))->toBe(0);
})->with(['consumption.value', 'connection_kw', 'overrides.kwp']);

it('serves the last result when PVGIS is down', function () {
    $first = $this->postJson(route('api.assess'), AssessFixtures::request());
    $first->assertOk();

    Cache::flush();
    PvgisFake::down();
    $this->travel(1)->hours();

    $second = $this->postJson(route('api.assess'), AssessFixtures::request());

    $second->assertOk();

    expect($second->json('id'))->toBe($first->json('id'))
        ->and($second->json('stale'))->toBeTrue()
        ->and($second->json('fetched_at'))->toBe('2026-12-04T10:45:00Z');
});

it('explains a PVGIS outage without a stored result', function () {
    PvgisFake::down();

    $response = $this->postJson(route('api.assess'), AssessFixtures::request());

    $response->assertStatus(503);

    expect($response->json('message'))->toBe(AssessmentMessages::PVGIS_UNAVAILABLE)
        ->and(Assessment::count())->toBe(0);
});

it('throttles assessments per IP', function () {
    foreach (range(1, 10) as $attempt) {
        $this->postJson(route('api.assess'), [])->assertUnprocessable();
    }

    $this->postJson(route('api.assess'), [])->assertTooManyRequests();
});
