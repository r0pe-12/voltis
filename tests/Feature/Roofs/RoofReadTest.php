<?php

use App\Models\Calibration;
use App\Models\Roof;
use App\Models\User;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Roofs\RoofsFixtures;

/**
 * GET /api/roofs and GET /api/roofs/{roof} answer only with the user's own
 * roofs in the shapes of roofs.json and roof.json: every measured or computed
 * number is Sourced, tilt and aspect take their sources from the latest
 * assessment, and the answer names every source it uses.
 */
beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
});

it('lists only my roofs in id order', function (): void {
    $me = User::factory()->create();
    $showcase = Roof::factory()->showcase()->for($me)->create();
    Roof::factory()->create();
    $second = Roof::factory()->for($me)->create(['label' => null]);

    $response = $this->actingAs($me)->getJson('/api/roofs');

    $response->assertOk();
    expect($response->json('roofs'))->toHaveCount(2)
        ->and($response->json('roofs.*.id'))->toBe([$showcase->id, $second->id])
        ->and($response->json('roofs.0.kwp.value'))->toEqualWithDelta(3.9, 0.0001)
        ->and($response->json('roofs.0.kwp.src'))->toBe('voltis')
        ->and($response->json('roofs.0.kwh_year'))->toBeNull()
        ->and($response->json('roofs.0.label'))->toBe('Podgorica, kod ugla Dositeja Obradovića i Aerodromske')
        ->and($response->json('roofs.0.centroid'))->toHaveCount(2)
        ->and($response->json('roofs.0.centroid.0'))->toEqualWithDelta(42.43226, 0.00005)
        ->and($response->json('roofs.0.centroid.1'))->toEqualWithDelta(19.27724, 0.00005)
        ->and($response->json('roofs.1.label'))->toBe('Krov 2')
        ->and($response->json('sources'))->toHaveKey('voltis');
    expectMatchesContract($response, 'roofs.json');
});

it('lists no roofs for a new account', function (): void {
    $response = $this->actingAs(User::factory()->create())->getJson('/api/roofs');

    $response->assertOk();
    expect($response->json('roofs'))->toBe([])
        ->and(json_decode((string) $response->getContent())->sources)->toEqual(new stdClass);
    expectMatchesContract($response, 'roofs.json');
});

it('shows a roof with its latest assessment and calibration', function (): void {
    $me = User::factory()->create();
    $roof = Roof::factory()->showcase()->for($me)->create();
    $newer = RoofsFixtures::assessment(['kwh_year' => 5100, 'created_at' => '2026-12-03T00:00:00Z'], $roof);
    RoofsFixtures::assessment(['created_at' => '2026-12-01T00:00:00Z'], $roof);
    Calibration::factory()->create([
        'roof_id' => $roof->id,
        'k' => 0.92,
        'window_days' => 20,
        'deviation_before_pct' => 12.5,
        'deviation_after_pct' => 3.1,
        'computed_at' => '2026-12-04T03:00:00Z',
    ]);

    $response = $this->actingAs($me)->getJson("/api/roofs/{$roof->id}");

    $response->assertOk();
    expect($response->json('assessment.kwh_year'))->toEqual(['value' => 5100, 'unit' => 'kWh', 'src' => 'pvgis'])
        ->and($response->json('assessment.id'))->toBe($newer->id)
        ->and($response->json('tilt_deg.src'))->toBe('user')
        ->and($response->json('kwp.src'))->toBe('rules')
        ->and($response->json('calibration.k.value'))->toEqualWithDelta(0.92, 0.001)
        ->and($response->json('calibration.k.src'))->toBe('voltis')
        ->and($response->json('calibration.computed_at'))->toBe('2026-12-04T03:00:00Z')
        ->and(array_keys($response->json('calibration')))->toBe(['k', 'computed_at'])
        ->and($response->json('sources'))->toHaveKeys(['pvgis', 'user', 'rules', 'voltis']);
    expectMatchesContract($response, 'roof.json');
});

it('takes tilt and aspect sources from the assessment', function (): void {
    $me = User::factory()->create();
    $roof = Roof::factory()->for($me)->create();
    RoofsFixtures::assessment([
        'inputs.tilt_deg' => null,
        'inputs.aspect_deg' => null,
        'roof_geometry.tilt_deg' => ['value' => 30.0, 'src' => 'param:default_tilt_sloped'],
        'roof_geometry.aspect_deg' => ['value' => 55.0, 'src' => 'voltis'],
    ], $roof);

    $response = $this->actingAs($me)->getJson("/api/roofs/{$roof->id}");

    $response->assertOk();
    expect($response->json('tilt_deg.src'))->toBe('param:default_tilt_sloped')
        ->and($response->json('aspect_deg.src'))->toBe('voltis')
        ->and($response->json('sources'))->toHaveKey('param:default_tilt_sloped');
    expectMatchesContract($response, 'roof.json');
});

it('marks kWp the user typed in as their own', function (): void {
    $me = User::factory()->create();
    $roof = Roof::factory()->for($me)->create();
    RoofsFixtures::assessment(['inputs.overrides.kwp' => 5.0], $roof);

    $response = $this->actingAs($me)->getJson("/api/roofs/{$roof->id}");

    $response->assertOk();
    expect($response->json('kwp.src'))->toBe('user');
});

it('shows a seeded roof without an assessment', function (): void {
    $me = User::factory()->create();
    $roof = Roof::factory()->showcase()->for($me)->create();

    $response = $this->actingAs($me)->getJson("/api/roofs/{$roof->id}");

    $response->assertOk();
    expect($response->json('assessment'))->toBeNull()
        ->and($response->json('tilt_deg.src'))->toBe('voltis')
        ->and($response->json('aspect_deg.src'))->toBe('voltis')
        ->and($response->json('kwp.src'))->toBe('voltis')
        ->and($response->json('calibration'))->toBe(['k' => ['value' => null, 'src' => 'voltis'], 'computed_at' => null])
        ->and($response->json('area_m2.value'))->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($response->json('grid_cell'))->toBe('42.4375_19.2875')
        ->and($response->json('geometry.type'))->toBe('Polygon')
        ->and($response->json('label'))->toBe('Podgorica, kod ugla Dositeja Obradovića i Aerodromske');
});

it('reports when each layer was refreshed', function (): void {
    $me = User::factory()->create();
    $roof = Roof::factory()->for($me)->create([
        'forecast_fetched_at' => '2026-12-04T09:45:49Z',
        'satellite_fetched_at' => null,
    ]);

    $show = $this->actingAs($me)->getJson("/api/roofs/{$roof->id}");
    $index = $this->actingAs($me)->getJson('/api/roofs');

    $show->assertOk();
    $index->assertOk();
    expect($show->json('forecast_fetched_at'))->toBe('2026-12-04T09:45:49Z')
        ->and($show->json('satellite_fetched_at'))->toBeNull()
        ->and($index->json('roofs.0.forecast_fetched_at'))->toBe('2026-12-04T09:45:49Z')
        ->and($index->json('roofs.0.satellite_fetched_at'))->toBeNull();
});
