<?php

use App\Services\Series\TrackedRoof;
use App\Services\Series\TrackedRoofRepository;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\Feature\Series\SeriesFixtures;

/**
 * The ids of the tracked roofs, in the order tracked() returns them.
 *
 * @return list<int>
 */
function trackedRoofIds(): array
{
    return app(TrackedRoofRepository::class)->tracked()
        ->map(fn (TrackedRoof $roof): int => $roof->id)
        ->values()
        ->all();
}

it('tracks the showcase roof at its centroid and cell', function () {
    Log::spy();
    $showcase = SeriesFixtures::showcaseRoof();

    $tracked = app(TrackedRoofRepository::class)->tracked();

    expect($tracked)->toHaveCount(1);

    $roof = $tracked->sole();

    expect($roof)->toBeInstanceOf(TrackedRoof::class)
        ->and($roof->id)->toBe($showcase->id)
        ->and($roof->cell)->toBe('42.4375_19.2875')
        ->and($roof->lat)->toEqualWithDelta(42.43226, 0.00005)
        ->and($roof->lng)->toEqualWithDelta(19.27724, 0.00005)
        ->and($roof->aspectDeg)->toBe(55.0)
        ->and($roof->tiltDeg)->toBe(30.0)
        ->and($roof->kwp)->toEqualWithDelta(3.9, 0.001);

    Log::shouldNotHaveReceived('warning');
});

it('sends the stored horizon', function () {
    SeriesFixtures::showcaseRoof();

    $horizon = app(TrackedRoofRepository::class)->tracked()->sole()->horizon;

    expect($horizon)->toBe(SeriesFixtures::terrain36())
        ->and($horizon)->toHaveCount(36)
        ->and($horizon[0])->toBe(3.8)
        ->and($horizon[8])->toBe(5.3);
});

it('sends the horizon stored for each roof, as floats', function () {
    $reversed = SeriesFixtures::roof(['horizon_json' => array_reverse(SeriesFixtures::terrain36())]);
    $wholeDegrees = SeriesFixtures::roof(['horizon_json' => range(0, 35)]);

    $horizons = app(TrackedRoofRepository::class)->tracked()
        ->mapWithKeys(fn (TrackedRoof $roof): array => [$roof->id => $roof->horizon]);

    expect($horizons[$reversed->id])->toBe(array_reverse(SeriesFixtures::terrain36()))
        ->and($horizons[$wholeDegrees->id])->toBe(array_map(fn (int $degrees): float => (float) $degrees, range(0, 35)));
});

it('skips a roof without a stored horizon', function () {
    Log::spy();
    $showcase = SeriesFixtures::showcaseRoof();
    $bez = SeriesFixtures::roof(['horizon_json' => null]);

    expect(trackedRoofIds())->toBe([$showcase->id]);

    Log::shouldHaveReceived('warning')
        ->with('series.roof_skipped', ['roof_id' => $bez->id, 'reason' => 'horizon_missing'])
        ->once();
});

it('skips a roof that pv-engine would reject', function (array $attributes, string $reason) {
    Log::spy();
    $showcase = SeriesFixtures::showcaseRoof();
    $invalid = SeriesFixtures::roof($attributes);

    expect(trackedRoofIds())->toBe([$showcase->id]);

    Log::shouldHaveReceived('warning')
        ->with('series.roof_skipped', ['roof_id' => $invalid->id, 'reason' => $reason])
        ->once();
})->with([
    'kwp 0' => [['kwp' => 0], 'kwp_invalid'],
    'tilt 95' => [['tilt_deg' => 95], 'tilt_invalid'],
    'aspect 200' => [['aspect_deg' => 200], 'aspect_invalid'],
    'horizon with 35 values' => [['horizon_json' => array_slice(SeriesFixtures::terrain36(), 0, 35)], 'horizon_invalid'],
    'horizon with one element "x"' => [['horizon_json' => ['x']], 'horizon_invalid'],
    'horizon as an object' => [['horizon_json' => ['combined' => SeriesFixtures::terrain36()]], 'horizon_invalid'],
    'kwp below 0' => [['kwp' => -1.5], 'kwp_invalid'],
    'kwp infinite' => [['kwp' => INF], 'kwp_invalid'],
    'tilt below 0' => [['tilt_deg' => -1], 'tilt_invalid'],
    'tilt NaN' => [['tilt_deg' => NAN], 'tilt_invalid'],
    'aspect below -180' => [['aspect_deg' => -181], 'aspect_invalid'],
    'horizon with 37 values' => [['horizon_json' => [...SeriesFixtures::terrain36(), 1.0]], 'horizon_invalid'],
    'horizon of 36 elements, one of them "x"' => [['horizon_json' => [...array_slice(SeriesFixtures::terrain36(), 0, 35), 'x']], 'horizon_invalid'],
    'horizon as a string' => [['horizon_json' => 'x'], 'horizon_invalid'],
]);

it('skips a roof whose outline has no centroid', function () {
    Log::spy();
    $showcase = SeriesFixtures::showcaseRoof();
    $empty = SeriesFixtures::roof(['geom' => DB::raw("ST_GeomFromText('POLYGON EMPTY', 4326)")]);

    expect(trackedRoofIds())->toBe([$showcase->id]);

    Log::shouldHaveReceived('warning')
        ->with('series.roof_skipped', ['roof_id' => $empty->id, 'reason' => 'geometry_empty'])
        ->once();
});

it('skips a roof whose grid cell is malformed', function () {
    Log::spy();
    $showcase = SeriesFixtures::showcaseRoof();
    $malformed = SeriesFixtures::roof(['grid_cell' => 'abc']);

    expect(trackedRoofIds())->toBe([$showcase->id]);

    Log::shouldHaveReceived('warning')
        ->with('series.roof_skipped', ['roof_id' => $malformed->id, 'reason' => 'grid_cell_invalid'])
        ->once();
});

it('tracks a roof on the bounds pv-engine accepts', function (array $attributes) {
    Log::spy();
    $roof = SeriesFixtures::roof($attributes);

    expect(trackedRoofIds())->toBe([$roof->id]);

    Log::shouldNotHaveReceived('warning');
})->with([
    'tilt 0' => [['tilt_deg' => 0]],
    'tilt 90' => [['tilt_deg' => 90]],
    'aspect -180' => [['aspect_deg' => -180]],
    'aspect 180' => [['aspect_deg' => 180]],
]);

it('reads every roof in one query, ordered by id', function () {
    $late = SeriesFixtures::roof(['id' => 1_000_000]);
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);

    DB::enableQueryLog();
    $tracked = app(TrackedRoofRepository::class)->tracked();

    expect(DB::getQueryLog())->toHaveCount(1)
        ->and($tracked->keys()->all())->toBe([0, 1, 2])
        ->and($tracked->map(fn (TrackedRoof $roof): int => $roof->id)->all())->toBe([$showcase->id, $other->id, $late->id]);
});

it('shapes a roof for pv-engine', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $roof = app(TrackedRoofRepository::class)->tracked()->sole();

    $engineRoof = $roof->toEngineRoof(-0.0035, 0.14);

    expect(array_keys($engineRoof))->toBe(['id', 'cell', 'lat', 'lon', 'tilt', 'aspect', 'kwp', 'gamma_pdc', 'loss', 'horizon'])
        ->and($engineRoof['id'])->toBe((string) $showcase->id)
        ->and($engineRoof['cell'])->toBe('42.4375_19.2875')
        ->and($engineRoof['lat'])->toBe($roof->lat)
        ->and($engineRoof['lon'])->toBe($roof->lng)
        ->and($engineRoof['tilt'])->toBe(30.0)
        ->and($engineRoof['aspect'])->toBe(55.0)
        ->and($engineRoof['kwp'])->toBe($roof->kwp)
        ->and($engineRoof['gamma_pdc'])->toBe(-0.0035)
        ->and($engineRoof['loss'])->toBe(0.14)
        ->and($engineRoof['horizon'])->toBe(SeriesFixtures::terrain36());
});

it('shapes a roof with the keys of the pv-engine reference request', function () {
    SeriesFixtures::showcaseRoof();
    $reference = json_decode(
        (string) file_get_contents(base_path('pv-engine/tests/fixtures/simulate_request.json')),
        true,
        flags: JSON_THROW_ON_ERROR,
    );

    $engineRoof = app(TrackedRoofRepository::class)->tracked()->sole()->toEngineRoof(-0.0035, 0.14);

    expect(array_keys($engineRoof))->toBe(array_keys($reference['roofs'][0]));
});
