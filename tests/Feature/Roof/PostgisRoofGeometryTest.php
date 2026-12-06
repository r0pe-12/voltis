<?php

use App\Services\Roof\PostgisRoofGeometry;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Roof\Support\RoofFixtures;

beforeEach(fn () => $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]));

it('analyzes the showcase roof 2090/144', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'gable', null);

    expect($roof->areaM2)->toEqualWithDelta(159.95, 0.02)          // katastar: 159,93
        ->and($roof->ridgeBearingDeg)->toEqualWithDelta(145.0, 0.1)
        ->and($roof->aspectDeg)->toBe(55.0)                       // mrežni sjever UTM-a bi dao 56
        ->and($roof->aspectSource)->toBe('oriented_envelope')
        ->and($roof->centroidLat)->toEqualWithDelta(42.432266, 0.000002)
        ->and($roof->centroidLng)->toEqualWithDelta(19.27725, 0.000002)
        ->and($roof->inMontenegro)->toBeTrue();
});

it('takes the ridge from the longer side', function (float $bearing, float $ridge, float $aspect) {
    $roof = app(PostgisRoofGeometry::class)
        ->analyze(RoofFixtures::rectangle(42.44, 19.26, 20, 10, $bearing), 'gable', null);

    expect($roof->ridgeBearingDeg)->toEqualWithDelta($ridge, 0.1)
        ->and($roof->aspectDeg)->toBe($aspect)
        ->and($roof->areaM2)->toEqualWithDelta(199.94, 0.05);
})->with([
    'north-south' => [0.0, 0.0, -90.0],
    'east-west' => [90.0, 90.0, 0.0],
    'rotated 30°' => [30.0, 30.0, -60.0],
    'rotated 120°' => [120.0, 120.0, 30.0],
    'rotated 150°' => [150.0, 150.0, 60.0],
]);

it('picks the southern slope of a square roof', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle(42.44, 19.26, 10, 10, 0), 'gable', null);

    expect($roof->ridgeBearingDeg)->toEqualWithDelta(90.0, 0.1)->and($roof->aspectDeg)->toBe(0.0);
});

it('treats a mono-pitch roof like a gable', function () {
    expect(app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'mono', null)->aspectDeg)->toBe(55.0);
});

it('uses the Overture roof direction when present', function () {
    $roof = app(PostgisRoofGeometry::class)
        ->analyze(RoofFixtures::rectangle(42.44, 19.26, 20, 10, 30), 'gable', 280.0);

    expect($roof->ridgeBearingDeg)->toBe(100.0)
        ->and($roof->aspectDeg)->toBe(10.0)
        ->and($roof->aspectSource)->toBe('roof_direction');
});

it('faces flat roofs south', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'flat', 280.0);

    expect($roof->aspectDeg)->toBe(0.0)
        ->and($roof->aspectSource)->toBe('flat_default')
        ->and($roof->ridgeBearingDeg)->toBeNull()
        ->and($roof->areaM2)->toEqualWithDelta(159.95, 0.02);
});

it('tolerates drawing defects', function (Closure $variant) {
    $roof = app(PostgisRoofGeometry::class)->analyze($variant(RoofFixtures::showcasePolygon()), 'gable', null);

    expect($roof->areaM2)->toEqualWithDelta(159.95, 0.02)->and($roof->aspectDeg)->toBe(55.0);
})->with([
    'reversed ring' => [fn (array $p) => ['type' => 'Polygon', 'coordinates' => [array_reverse($p['coordinates'][0])]]],
    'unclosed ring' => [fn (array $p) => ['type' => 'Polygon', 'coordinates' => [array_slice($p['coordinates'][0], 0, -1)]]],
    'multipolygon' => [fn (array $p) => ['type' => 'MultiPolygon', 'coordinates' => [$p['coordinates']]]],
]);

it('repairs a self-intersecting outline', function () {
    $c = RoofFixtures::rectangle(42.44, 19.26, 20, 10, 90)['coordinates'][0];
    $bowTie = ['type' => 'Polygon', 'coordinates' => [[$c[0], $c[2], $c[1], $c[3], $c[0]]]];

    expect(app(PostgisRoofGeometry::class)->analyze($bowTie, 'gable', null)->areaM2)->toEqualWithDelta(99.97, 0.5);
});

it('rejects unusable input', function (array $polygon, string $roofType) {
    app(PostgisRoofGeometry::class)->analyze($polygon, $roofType, null);
})->throws(InvalidArgumentException::class)->with([
    'point' => [['type' => 'Point', 'coordinates' => [19.26, 42.44]], 'gable'],
    'two points' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.26, 42.44]]]], 'gable'],
    'collinear' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.2602, 42.44], [19.26, 42.44]]]], 'gable'],
    'latitude out of range' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 95.0], [19.27, 95.0], [19.27, 95.1], [19.26, 95.0]]]], 'gable'],
    'unknown roof type' => [RoofFixtures::showcasePolygon(), 'hip'],
]);

it('knows when a roof is outside Montenegro', function (float $lat, float $lng) {
    expect(app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle($lat, $lng, 10, 10, 0), 'flat', null)->inMontenegro)->toBeFalse();
})->with([
    'Dubrovnik' => [42.6507, 18.0944],
    'Skadar' => [42.0683, 19.5126],
    'Trebinje' => [42.7114, 18.3442],
]);

it('refuses to guess without the border', function () {
    DB::table('montenegro_border')->delete();

    app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'gable', null);
})->throws(LogicException::class);

it('treats a near-square roof as a square within the ridge tolerance', function (float $widthM, float $ridge, float $aspect) {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle(42.44, 19.26, 10, $widthM, 0), 'gable', null);

    expect($roof->ridgeBearingDeg)->toEqualWithDelta($ridge, 0.1)->and($roof->aspectDeg)->toBe($aspect);
})->with([
    'within 1 %: the southern slope wins' => [9.95, 90.0, 0.0],
    'beyond 1 %: the longer side wins' => [9.8, 0.0, -90.0],
]);

it('breaks a tie between equally southern slopes to the east', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle(42.44, 19.26, 10, 10, 45), 'gable', null);

    expect($roof->ridgeBearingDeg)->toEqualWithDelta(45.0, 0.1)->and($roof->aspectDeg)->toBe(-45.0);
});

it('subtracts holes and drops holes that enclose nothing', function (Closure $hole, float $area) {
    $outer = RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0)['coordinates'][0];
    $polygon = ['type' => 'Polygon', 'coordinates' => [$outer, $hole()]];

    expect(app(PostgisRoofGeometry::class)->analyze($polygon, 'gable', null)->areaM2)->toEqualWithDelta($area, 0.05);
})->with([
    '4 m square hole' => [fn () => array_reverse(RoofFixtures::rectangle(42.44, 19.26, 4, 4, 0)['coordinates'][0]), 183.94],
    '4 m square hole on the west wall' => [fn () => [
        RoofFixtures::offset(42.44, 19.26, -5, -2),                                   // on the wall, 5 m west of the centre
        RoofFixtures::offset(42.44, 19.26, -5, 2),
        RoofFixtures::offset(42.44, 19.26, -1, 2),
        RoofFixtures::offset(42.44, 19.26, -1, -2),
        RoofFixtures::offset(42.44, 19.26, -5, -2),
    ], 183.94],
    'hole of two points' => [fn () => [[19.26, 42.44], [19.26001, 42.44]], 199.94],
    'hole of three collinear points' => [fn () => [
        RoofFixtures::offset(42.44, 19.26, -2, 0),
        RoofFixtures::offset(42.44, 19.26, 0, 0),
        RoofFixtures::offset(42.44, 19.26, 2, 0),
        RoofFixtures::offset(42.44, 19.26, -2, 0),
    ], 199.94],
]);

it('rejects a hole that is not inside its exterior ring', function (Closure $polygon) {
    app(PostgisRoofGeometry::class)->analyze($polygon(), 'gable', null);
})->throws(InvalidArgumentException::class, 'not inside its exterior ring')->with([
    'hole beyond the wall' => [fn () => ['type' => 'Polygon', 'coordinates' => [
        RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0)['coordinates'][0],
        RoofFixtures::squareAt(42.44, 19.26, 90, 30, 4)['coordinates'][0],
    ]]],
    'hole across the wall' => [fn () => ['type' => 'Polygon', 'coordinates' => [
        RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0)['coordinates'][0],
        RoofFixtures::squareAt(42.44, 19.26, 90, 5, 4)['coordinates'][0],              // centred on the east wall
    ]]],
    'hole inside another part' => [fn () => ['type' => 'MultiPolygon', 'coordinates' => [
        [RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0)['coordinates'][0], RoofFixtures::squareAt(42.44, 19.26, 90, 30, 4)['coordinates'][0]],
        RoofFixtures::squareAt(42.44, 19.26, 90, 30, 10)['coordinates'],
    ]]],
]);

it('counts overlapping parts of a multipolygon once', function (Closure $parts, float $area) {
    $multi = ['type' => 'MultiPolygon', 'coordinates' => array_map(fn (array $polygon) => $polygon['coordinates'], $parts())];

    expect(app(PostgisRoofGeometry::class)->analyze($multi, 'gable', null)->areaM2)->toEqualWithDelta($area, 0.05);
})->with([
    'parts 5 m east and 3 m north of each other' => [function () {
        [$lng, $lat] = RoofFixtures::offset(42.44, 19.26, 5, 3);

        return [RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0), RoofFixtures::rectangle($lat, $lng, 20, 10, 0)];
    }, 314.91],                                                                                      // 200 + 200 − 5 · 17
    'a part inside another' => [fn () => [
        RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0),
        RoofFixtures::rectangle(42.44, 19.26, 4, 4, 0),
    ], 199.94],
]);

it('sums the parts of a multipolygon', function () {
    $multi = ['type' => 'MultiPolygon', 'coordinates' => [
        RoofFixtures::squareAt(42.44, 19.26, 270, 15, 10)['coordinates'],
        RoofFixtures::squareAt(42.44, 19.26, 90, 15, 10)['coordinates'],
    ]];

    expect(app(PostgisRoofGeometry::class)->analyze($multi, 'flat', null)->areaM2)->toEqualWithDelta(199.94, 0.05);
});

it('ignores altitudes in the outline', function () {
    $showcase = RoofFixtures::showcasePolygon();
    $withAltitude = ['type' => 'Polygon', 'coordinates' => [array_map(fn (array $p) => [$p[0], $p[1], 55.0], $showcase['coordinates'][0])]];

    $roof = app(PostgisRoofGeometry::class)->analyze($withAltitude, 'gable', null);

    expect($roof->areaM2)->toEqualWithDelta(159.95, 0.02)->and($roof->aspectDeg)->toBe(55.0);
});

it('never returns negative zero', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle(-0.0000001, -0.0000001, 10, 10, 0), 'flat', null);

    expect(fdiv(1.0, $roof->centroidLat))->toBe(INF)
        ->and(fdiv(1.0, $roof->centroidLng))->toBe(INF)
        ->and(fdiv(1.0, $roof->aspectDeg))->toBe(INF)
        ->and($roof->inMontenegro)->toBeFalse();
});

it('rejects more unusable input', function (array $polygon, ?float $roofDirection) {
    app(PostgisRoofGeometry::class)->analyze($polygon, 'gable', $roofDirection);
})->throws(InvalidArgumentException::class)->with([
    'no type' => [['coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.2601, 42.4401], [19.26, 42.44]]]], null],
    'line string' => [['type' => 'LineString', 'coordinates' => [[19.26, 42.44], [19.2601, 42.44]]], null],
    'no rings' => [['type' => 'Polygon', 'coordinates' => []], null],
    'empty ring' => [['type' => 'Polygon', 'coordinates' => [[]]], null],
    'no polygons' => [['type' => 'MultiPolygon', 'coordinates' => []], null],
    'one degenerate part of a multipolygon' => [['type' => 'MultiPolygon', 'coordinates' => [
        [[[19.26, 42.44], [19.2601, 42.44], [19.2601, 42.4401], [19.26, 42.44]]],
        [[[19.27, 42.44], [19.2701, 42.44], [19.27, 42.44]]],
    ]], null],
    'longitude out of range' => [['type' => 'Polygon', 'coordinates' => [[[200.0, 42.44], [200.1, 42.44], [200.1, 42.45], [200.0, 42.44]]]], null],
    'coordinate as text' => [['type' => 'Polygon', 'coordinates' => [[['19.26', 42.44], [19.2601, 42.44], [19.2601, 42.4401], [19.26, 42.44]]]], null],
    'coordinate not a number' => [['type' => 'Polygon', 'coordinates' => [[[NAN, 42.44], [19.2601, 42.44], [19.2601, 42.4401], [19.26, 42.44]]]], null],
    'point with one value' => [['type' => 'Polygon', 'coordinates' => [[[19.26], [19.2601, 42.44], [19.2601, 42.4401], [19.26, 42.44]]]], null],
    'sliver that rounds to no area' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.26005, 42.44000000001], [19.26, 42.44]]]], null],
    'hole equal to the exterior ring' => [['type' => 'Polygon', 'coordinates' => [
        [[19.26, 42.44], [19.2601, 42.44], [19.2601, 42.4401], [19.26, 42.4401], [19.26, 42.44]],
        [[19.26, 42.44], [19.26, 42.4401], [19.2601, 42.4401], [19.2601, 42.44], [19.26, 42.44]],
    ]], null],
    'roof direction not a number' => [RoofFixtures::showcasePolygon(), NAN],
]);
