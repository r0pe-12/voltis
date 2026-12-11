<?php

use App\Contracts\AssessmentService;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Sleep;
use Illuminate\Support\Str;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();
    PvgisFake::up();
});

/**
 * Every key of the JSON value, at any depth.
 *
 * @return list<string>
 */
function packKeys(mixed $value): array
{
    if (! is_array($value)) {
        return [];
    }

    $keys = [];

    foreach ($value as $key => $item) {
        $keys = [...$keys, (string) $key, ...packKeys($item)];
    }

    return $keys;
}

it('returns the technical fields of the showcase roof', function () {
    AssessFixtures::insertShowcaseParcel();
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();
    expectMatchesContract($response, 'pack.json');

    expect($response->json('eligible'))->toBeTrue()
        ->and($response->json('regime'))->toBe('net_metering')
        ->and($response->json('parcel_no'))->toBe(['value' => '2090/144', 'src' => 'emapa'])
        ->and($response->json('cadastral_municipality.value'))->toBe('Podgorica III')
        ->and($response->json('location.value'))->toBe('Podgorica')
        ->and($response->json('installed_kw'))->toBe(['value' => 3.9, 'unit' => 'kW', 'src' => 'rules'])
        ->and($response->json('connection_kw.value'))->toBe(11.0)
        ->and($response->json('kwh_month.value'))->toBe(AssessFixtures::SHOWCASE_KWH_MONTH)
        ->and($response->json('cedis_decision_days.value'))->toBe(30.0)
        ->and($response->json('sources'))->toHaveKeys(['emapa', 'param:cedis_decision_days'])
        ->and(packKeys($response->json()))->not->toContain('name', 'jmb', 'phone', 'email');
});

it('falls back to the eMapa building for the parcel', function () {
    AssessFixtures::insertShowcaseEmapa();
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['emapa_building_id' => 173393]));

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('parcel_no.value'))->toBe('2090/144');
});

it('leaves parcel fields to the user when nothing is known', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('parcel_no'))->toBe(['value' => null, 'src' => 'user'])
        ->and($response->json('location.value'))->toBeNull();
});

it('marks an apartment building as not eligible', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input(['building_type' => 'apartment_building']));

    $response = $this->getJson(route('api.assessments.pack', $assessment->id));

    $response->assertOk();

    expect($response->json('eligible'))->toBeFalse();
});

it('returns 404 for unknown and malformed ids', function () {
    $this->getJson(route('api.assessments.pack', (string) Str::uuid()))->assertNotFound();
    $this->getJson(route('api.assessments.pack', 'not-a-uuid'))->assertNotFound();
});
