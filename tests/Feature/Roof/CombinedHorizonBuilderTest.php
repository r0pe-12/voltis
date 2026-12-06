<?php

use App\Contracts\EmapaClient;
use App\Contracts\PvgisClient;
use App\Exceptions\SourceUnavailable;
use App\Services\Roof\CombinedHorizonBuilder;
use App\Support\Horizon;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Mockery\MockInterface;
use Tests\Feature\Roof\Support\RoofFixtures;

beforeEach(function () {
    $this->seed(ParametersSeeder::class);
    config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52']);
    $this->terrain = RoofFixtures::terrain36();
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldReceive('horizon')->andReturn($this->terrain));
    $this->mock(EmapaClient::class, fn (MockInterface $m) => $m->shouldNotReceive('buildingAt'));   // odluka 4: bez eMape
});

it('combines the PVGIS terrain with a taller neighbour', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->terrain36)->toBe($this->terrain)
        ->and($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 19.0]))      // atan(20 / 58)
        ->and($result->combined36[9])->toBe(19.0)
        ->and($result->combined36[0])->toBe(3.8)
        ->and($result->combined36[8])->toBe(5.3)
        ->and($result->hash)->toBe(Horizon::hash($result->combined36))
        ->and($result->sourceKeys)->toBe(['overture', 'param:neighbor_radius', 'pvgis']);
});

it('lets a stored eMapa height override Overture', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900002, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 25.8]))      // atan(28 / 58)
        ->and($result->sourceKeys)->toBe(['emapa', 'overture', 'param:neighbor_radius', 'pvgis']);
});

it('uses a stored eMapa building that Overture lacks', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 270, 100, 4), height: 5.0);       // niži susjed, daje 0
    RoofFixtures::insertEmapa(900003, RoofFixtures::squareAt(42.44, 19.26, 180, 40, 6), 20.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([18 => 12.2]))     // atan(8 / 37)
        ->and($result->sourceKeys)->toBe(['emapa', 'overture', 'param:neighbor_radius', 'pvgis']);
});

it('uses floors when the height is missing', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), numFloors: 7);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 8.8]))       // atan(9 / 58)
        ->and($result->sourceKeys)->toContain('param:floor_height');
});

it('never returns negative angles for lower neighbours', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 8.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([]))
        ->and($result->combined36)->toBe($this->terrain);
});

it('excludes the roof building by key', function (Closure $key) {
    $tower = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900001, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    expect(app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, $key($tower))->buildings36)
        ->toBe(RoofFixtures::buildingsHorizon([]));
})->with([
    'overture key' => [fn (string $id) => "overture:{$id}"],
    'emapa key' => [fn (string $id) => 'emapa:900001'],
]);

it('reads an eMapa key as a decimal integer', function (string $key, array $expected) {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900001, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    expect(app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, $key)->buildings36)
        ->toBe(RoofFixtures::buildingsHorizon($expected));
})->with([
    'leading zeros' => ['emapa:00900001', []],
    'plus sign' => ['emapa:+900001', []],
    'leading zero of another building' => ['emapa:0900002', [9 => 25.8]],                    // atan(28 / 58): the tower stays
]);

it('does not invent neighbours where no building data exists', function (float $lat, float $lng, float $roofHeight) {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $result = app(CombinedHorizonBuilder::class)->build($lat, $lng, $roofHeight, null);

    expect($result->buildings36)->toBeNull()
        ->and($result->combined36)->toBe($this->terrain)
        ->and($result->sourceKeys)->toBe(['pvgis']);
})->with([                                                                               // okvir zadat u beforeEach
    'Kolašin, outside the configured import box' => [42.82291, 19.52117, 12.0],
    'unknown roof height' => [42.44, 19.26, 0.0],
]);

it('rejects a malformed building key', function () {
    app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, 'roof-1');
})->throws(InvalidArgumentException::class);

it('passes PVGIS outages through', function () {
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldReceive('horizon')->andThrow(new SourceUnavailable('pvgis', 'timeout')));

    app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);
})->throws(SourceUnavailable::class);

it('takes the highest angle when several neighbours share a sector', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 120, 4), height: 60.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 22.1]));   // atan(48 / 118) beats atan(20 / 58)
});

it('leaves out a neighbour whose height is unknown', function () {
    DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => null]);  // before the first read of Parameters
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4));
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 180, 40, 6), height: 20.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([18 => 12.2]))     // atan(8 / 37)
        ->and($result->sourceKeys)->toBe(['overture', 'param:neighbor_radius', 'pvgis']);
});

it('never returns a negative zero for a neighbour just below the roof', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 11.97);   // atan(-0.03 / 58) rounds to -0.0

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect(json_encode($result->buildings36))->toBe(json_encode(RoofFixtures::buildingsHorizon([])));
});

it('keeps the terrain alone without a usable neighbour radius', function (?float $radius) {
    DB::table('parameters')->where('key', 'neighbor_radius')->update(['value' => $radius]);    // before the first read of Parameters
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBeNull()
        ->and($result->combined36)->toBe($this->terrain)
        ->and($result->sourceKeys)->toBe(['pvgis']);
})->with([
    'unset' => [null],
    'zero' => [0.0],
    'negative' => [-150.0],
]);

it('checks the building key before any call', function (string $key) {
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldNotReceive('horizon'));

    app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, $key);
})->throws(InvalidArgumentException::class)->with([
    'empty' => [''],
    'overture without id' => ['overture:'],
    'emapa without id' => ['emapa:'],
    'emapa with letters' => ['emapa:abc'],
    'emapa with a fraction' => ['emapa:12.5'],
    'emapa with a space' => ['emapa: 12'],
    'emapa beyond the integer range' => ['emapa:99999999999999999999'],
    'unknown prefix' => ['parcel:2090/144'],
    'upper-case prefix' => ['OVERTURE:abc'],
]);

it('rejects a point or roof height that is not finite before any call', function (float $lat, float $lng, float $roofHeight) {
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldNotReceive('horizon'));

    app(CombinedHorizonBuilder::class)->build($lat, $lng, $roofHeight, null);
})->throws(InvalidArgumentException::class)->with([
    'latitude NaN' => [NAN, 19.26, 12.0],
    'longitude infinite' => [42.44, INF, 12.0],
    'roof height NaN' => [42.44, 19.26, NAN],
    'roof height infinite' => [42.44, 19.26, INF],
]);

it('reads nothing from the database when PVGIS is down', function () {
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldReceive('horizon')->andThrow(new SourceUnavailable('pvgis', 'timeout')));
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    DB::enableQueryLog();

    expect(fn () => app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null))->toThrow(SourceUnavailable::class)
        ->and(DB::getQueryLog())->toBe([]);
});
