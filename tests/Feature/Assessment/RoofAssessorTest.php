<?php

use App\Contracts\Data\HorizonResult;
use App\Contracts\HorizonBuilder;
use App\Exceptions\SourceUnavailable;
use App\Services\Assessment\AssessInputData;
use App\Services\Assessment\RoofAssessor;
use App\Support\Horizon;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Illuminate\Validation\ValidationException;
use Mockery\MockInterface;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    PvgisFake::up();
});

it('assesses the drawn showcase roof', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input());
    $block = $roof->roofBlock();

    expect($roof->areaM2['value'])->toEqualWithDelta(159.95, 0.02)
        ->and($roof->areaM2['unit'])->toBe('m²')
        ->and($roof->areaM2['src'])->toBe('user')
        ->and(array_keys($roof->areaM2))->toBe(['value', 'unit', 'src'])
        ->and($roof->usableAreaM2)->toBe(['value' => 112.0, 'unit' => 'm²', 'src' => 'param:usable_factor'])
        ->and($roof->maxKwp)->toBe(['value' => 25.2, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'])
        ->and($roof->roofMaxKwp)->toEqualWithDelta(25.19, 0.01)
        ->and($roof->aspectDeg)->toBe(['value' => 54.0, 'src' => 'user'])
        ->and($roof->tiltDeg)->toBe(['value' => 30.0, 'src' => 'user'])
        ->and($block['centroid'])->toHaveCount(2)
        ->and($block['centroid'][0])->toEqualWithDelta(42.432266, 0.000002)
        ->and($block['centroid'][1])->toEqualWithDelta(19.27725, 0.000002)
        ->and($block['in_montenegro'])->toBeTrue()
        ->and($roof->horizon->terrain36)->toBe(AssessFixtures::terrain36())
        ->and($roof->horizon->buildings36)->toBeNull()
        ->and($roof->horizon->combined36)->toBe($roof->horizon->terrain36)
        ->and(PvgisFake::calls('optimal'))->toBe(0);
});

it('asks for the horizon at the centroid of the roof', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input());

    $horizonRequests = Http::recorded(fn (Request $request): bool => PvgisFake::endpoint($request) === 'printhorizon');

    expect($horizonRequests)->toHaveCount(1);

    $query = PvgisFake::query($horizonRequests->first()[0]);

    expect($query['lat'])->toBe(sprintf('%.6f', $roof->analysis->centroidLat))
        ->and($query['lon'])->toBe(sprintf('%.6f', $roof->analysis->centroidLng));
});

it('takes the aspect from the outline when the user gives none', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input(['aspect_deg' => null]));

    expect($roof->aspectDeg)->toBe(['value' => 55.0, 'src' => 'voltis'])
        ->and($roof->roofBlock()['aspect_method'])->toBe('oriented_envelope');
});

it('takes the aspect from the Overture ridge', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, null, 280.0);

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input([
        'polygon' => null,
        'building_id' => 'ovt-1',
        'aspect_deg' => null,
    ]));

    expect($roof->aspectDeg)->toBe(['value' => 10.0, 'src' => 'overture'])
        ->and($roof->areaM2['src'])->toBe('overture')
        ->and($roof->roofBlock()['aspect_method'])->toBe('roof_direction');
});

it('takes the area of a sent Overture part and the ridge and height of its building', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, null, 280.0);

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input([
        'polygon' => AssessFixtures::showcasePolygon(),
        'building_id' => 'ovt-1',
        'aspect_deg' => null,
    ]));

    expect($roof->areaM2['value'])->toEqualWithDelta(159.95, 0.02)
        ->and($roof->areaM2['unit'])->toBe('m²')
        ->and($roof->areaM2['src'])->toBe('overture')
        ->and($roof->aspectDeg)->toBe(['value' => 10.0, 'src' => 'overture'])
        ->and($roof->roofHeightM)->toBe(['value' => 9.0, 'unit' => 'm', 'src' => 'overture'])
        ->and($roof->subject->outlineSource)->toBe('overture');
});

it('measures a sent Overture part smaller than its building', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, null, 280.0);
    $part = AssessFixtures::square(42.43226, 19.27724, 8);

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input([
        'polygon' => $part,
        'building_id' => 'ovt-1',
        'aspect_deg' => null,
    ]));

    expect($roof->areaM2['value'])->toEqualWithDelta(64.0, 0.5)
        ->and($roof->areaM2['unit'])->toBe('m²')
        ->and($roof->areaM2['src'])->toBe('overture')
        ->and($roof->usableAreaM2['value'])->toEqualWithDelta(44.8, 0.4)
        ->and($roof->aspectDeg)->toBe(['value' => 10.0, 'src' => 'overture'])
        ->and($roof->roofHeightM)->toBe(['value' => 9.0, 'unit' => 'm', 'src' => 'overture'])
        ->and($roof->subject->polygon)->toBe($part)
        ->and($roof->subject->outlineSource)->toBe('overture');
});

it('uses the cadastral area and the user\'s panel figures', function () {
    AssessFixtures::insertShowcaseEmapa();

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input([
        'polygon' => null,
        'emapa_building_id' => 173393,
        'overrides' => ['usable_factor' => 0.6, 'panel_wp_per_m2' => 200],
    ]));

    expect($roof->areaM2)->toBe(['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa'])
        ->and($roof->usableAreaM2)->toBe(['value' => 96.0, 'unit' => 'm²', 'src' => 'user'])
        ->and($roof->maxKwp)->toBe(['value' => 19.2, 'unit' => 'kWp', 'src' => 'user'])
        ->and($roof->roofMaxKwp)->toEqualWithDelta(19.19, 0.01);
});

it('follows panel parameters from the table', function () {
    AssessFixtures::setParameter('usable_factor', 0.6);
    AssessFixtures::setParameter('panel_wp_per_m2', 170.0);

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input());

    expect($roof->usableAreaM2)->toBe(['value' => 96.0, 'unit' => 'm²', 'src' => 'param:usable_factor'])
        ->and($roof->maxKwp)->toBe(['value' => 16.3, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'])
        ->and($roof->roofMaxKwp)->toEqualWithDelta(16.31, 0.02);
});

it('hands the rules an unrounded roof maximum', function () {
    AssessFixtures::setParameter('usable_factor', 0.6);
    AssessFixtures::setParameter('panel_wp_per_m2', 170.0);
    $tinyRoof = ['polygon' => AssessFixtures::square(42.43226, 19.27724, 0.6)];

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input($tinyRoof));

    expect($roof->maxKwp['value'])->toBe(0.0)
        ->and($roof->roofMaxKwp)->toEqualWithDelta(0.0367, 0.001)
        ->and($roof->roofMaxKwp)->toBeGreaterThan(0.0);

    AssessFixtures::setParameter('panel_wp_per_m2', null, true);

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input($tinyRoof));

    expect($roof->roofMaxKwp)->toBeNull()
        ->and($roof->maxKwp['value'])->toBeNull()
        ->and($roof->maxKwp['src'])->toBe('param:panel_wp_per_m2');
});

it('gives no usable area or roof maximum while the usable factor has no value', function () {
    AssessFixtures::setParameter('usable_factor', null, true);

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input());

    expect($roof->usableAreaM2)->toBe(['value' => null, 'unit' => 'm²', 'src' => 'param:usable_factor'])
        ->and($roof->maxKwp)->toBe(['value' => null, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'])
        ->and($roof->roofMaxKwp)->toBeNull();
});

it('never hands the rules a roof maximum of zero', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input(['overrides' => ['usable_factor' => 0]]));

    expect($roof->usableAreaM2)->toBe(['value' => 0.0, 'unit' => 'm²', 'src' => 'user'])
        ->and($roof->maxKwp)->toBe(['value' => null, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'])
        ->and($roof->roofMaxKwp)->toBeNull();
});

it('takes area and height from eMapa for a sent outline', function () {
    AssessFixtures::insertShowcaseEmapa();

    $roof = app(RoofAssessor::class)->assess(AssessInputData::fromArray(AssessFixtures::contractRequest()));
    $block = $roof->roofBlock();
    $sources = array_column(array_filter($block, fn (mixed $value): bool => is_array($value) && array_key_exists('src', $value)), 'src');

    expect($roof->areaM2)->toBe(['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa'])
        ->and($roof->aspectDeg)->toBe(['value' => 55.0, 'src' => 'voltis'])
        ->and($roof->tiltDeg)->toBe(['value' => 30.0, 'src' => 'param:default_tilt_sloped'])
        ->and($roof->roofHeightM)->toBe(['value' => 12.0, 'unit' => 'm', 'src' => 'emapa'])
        ->and($block['aspect_method'])->toBe('oriented_envelope')
        ->and($block['roof_height_m'])->toBe($roof->roofHeightM)
        ->and($sources)->toHaveCount(6)
        ->and($sources)->not->toContain('user');
});

it('asks PVGIS for the tilt of a flat roof', function () {
    $optimal = PvgisFake::json('tests/Feature/Assessment/Fixtures/pvgis_optimal.json');

    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input([
        'roof_type' => 'flat',
        'tilt_deg' => null,
        'aspect_deg' => null,
    ]));

    $optimalRequest = Http::recorded(fn (Request $request): bool => PvgisFake::endpoint($request) === 'optimal')->first()[0];

    expect($roof->tiltDeg)->toBe(['value' => 37.0, 'src' => 'pvgis'])
        ->and($roof->tiltDeg['value'])->toBe((float) $optimal['inputs']['mounting_system']['fixed']['slope']['value'])
        ->and($roof->aspectDeg)->toBe(['value' => 0.0, 'src' => 'voltis'])
        ->and($roof->roofBlock()['aspect_method'])->toBe('flat_default')
        ->and(PvgisFake::calls('optimal'))->toBe(1)
        ->and(PvgisFake::query($optimalRequest)['lat'])->toBe(sprintf('%.6f', $roof->analysis->centroidLat))
        ->and(PvgisFake::query($optimalRequest)['lon'])->toBe(sprintf('%.6f', $roof->analysis->centroidLng));
});

it('keeps the tilt the user gives a flat roof', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input(['roof_type' => 'flat', 'tilt_deg' => 15]));

    expect($roof->tiltDeg)->toBe(['value' => 15.0, 'src' => 'user'])
        ->and($roof->aspectDeg)->toBe(['value' => 54.0, 'src' => 'user'])
        ->and(PvgisFake::calls('optimal'))->toBe(0);
});

it('uses the default tilt for a sloped roof', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input(['tilt_deg' => null]));

    expect($roof->tiltDeg)->toBe(['value' => 30.0, 'src' => 'param:default_tilt_sloped'])
        ->and(PvgisFake::calls('optimal'))->toBe(0);
});

it('passes roof height and exclusion key to the horizon', function () {
    AssessFixtures::insertShowcaseEmapa();
    $calls = [];

    $this->mock(HorizonBuilder::class, function (MockInterface $mock) use (&$calls) {
        $mock->shouldReceive('build')->andReturnUsing(function (float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey) use (&$calls): HorizonResult {
            $calls[] = ['lat' => $lat, 'lng' => $lng, 'height' => $roofHeightM, 'key' => $excludeBuildingKey];

            return new HorizonResult(AssessFixtures::terrain36(), null, AssessFixtures::terrain36(), Horizon::hash(AssessFixtures::terrain36()), ['pvgis']);
        });
    });

    $emapaRoof = app(RoofAssessor::class)->assess(AssessFixtures::input(['polygon' => null, 'emapa_building_id' => 173393]));
    $drawnRoof = app(RoofAssessor::class)->assess(AssessFixtures::input());

    AssessFixtures::setParameter('assumed_building_height', null, true);

    $roofWithoutHeight = app(RoofAssessor::class)->assess(AssessFixtures::input());

    expect(array_map(fn (array $call): array => [$call['height'], $call['key']], $calls))->toBe([
        [12.0, 'emapa:173393'],
        [6.0, null],
        [0.0, null],
    ])
        ->and([$calls[0]['lat'], $calls[0]['lng']])->toBe([$emapaRoof->analysis->centroidLat, $emapaRoof->analysis->centroidLng])
        ->and([$calls[1]['lat'], $calls[1]['lng']])->toBe([$drawnRoof->analysis->centroidLat, $drawnRoof->analysis->centroidLng])
        ->and($emapaRoof->horizon->sourceKeys)->toBe(['pvgis'])
        ->and($drawnRoof->roofHeightM)->toBe(['value' => 6.0, 'unit' => 'm', 'src' => 'param:assumed_building_height'])
        ->and($roofWithoutHeight->roofHeightM)->toBeNull()
        ->and($roofWithoutHeight->roofBlock()['roof_height_m'])->toBeNull();
});

it('rejects an outline it cannot repair', function (array $polygon) {
    expect(fn () => app(RoofAssessor::class)->assess(AssessFixtures::input(['polygon' => $polygon])))
        ->toThrow(function (ValidationException $e) {
            expect($e->errors()['polygon'])->toBe(['Obris krova nije ispravan. Nacrtaj krov ponovo.'])
                ->and($e->errors())->toHaveCount(1);
        });

    expect(PvgisFake::calls('printhorizon'))->toBe(0)
        ->and(PvgisFake::calls('optimal'))->toBe(0);
})->with([
    'two points' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.26, 42.44]]]]],
    'collinear points' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.2602, 42.44], [19.26, 42.44]]]]],
    'latitude over 90' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 91.0], [19.2601, 42.4401], [19.26, 42.44]]]]],
]);

it('lets an unavailable PVGIS horizon through', function () {
    Sleep::fake();
    PvgisFake::down();

    expect(fn () => app(RoofAssessor::class)->assess(AssessFixtures::input()))
        ->toThrow(SourceUnavailable::class);

    expect(PvgisFake::calls('printhorizon'))->toBeGreaterThanOrEqual(1)
        ->and(PvgisFake::calls('optimal'))->toBe(0);
});

it('lets unavailable optimal angles of a flat roof through', function () {
    Sleep::fake();
    $this->mock(HorizonBuilder::class, function (MockInterface $mock) {
        $mock->shouldReceive('build')
            ->andReturn(new HorizonResult(AssessFixtures::terrain36(), null, AssessFixtures::terrain36(), Horizon::hash(AssessFixtures::terrain36()), ['pvgis']));
    });
    PvgisFake::down();

    expect(fn () => app(RoofAssessor::class)->assess(AssessFixtures::input(['roof_type' => 'flat', 'tilt_deg' => null])))
        ->toThrow(SourceUnavailable::class);

    expect(PvgisFake::calls('optimal'))->toBeGreaterThanOrEqual(1)
        ->and(PvgisFake::calls('printhorizon'))->toBe(0);
});

it('knows a roof outside Montenegro', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input(['polygon' => AssessFixtures::square(42.0683, 19.5126, 10)]));

    expect($roof->roofBlock()['in_montenegro'])->toBeFalse();
});

it('keeps the roof block keys stable', function () {
    $roof = app(RoofAssessor::class)->assess(AssessFixtures::input());

    expect(array_keys($roof->roofBlock()))->toBe([
        'area_m2', 'usable_area_m2', 'max_kwp', 'aspect_deg', 'tilt_deg', 'centroid', 'in_montenegro', 'roof_height_m', 'aspect_method',
    ]);
});
