<?php

use App\Contracts\EmapaClient;
use App\Services\Roof\NeighborHeights;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Mockery\MockInterface;
use Tests\Feature\Roof\Support\RoofFixtures;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

it('prefers the stored eMapa height', function () {
    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58, 32.0, null, 900001, 40.0)]))
        ->toBe(['heights' => ['a' => 40.0], 'sources' => ['emapa']]);
});

it('mixes sources across neighbours and sectors', function () {
    $hits = [
        RoofFixtures::sectorHit(80, 'a', 60, 32.0, null, 900001, 40.0),
        RoofFixtures::sectorHit(90, 'a', 58, 32.0, null, 900001, 40.0),
        RoofFixtures::sectorHit(90, 'b', 80, 15.0),
    ];

    expect(app(NeighborHeights::class)->resolve($hits))
        ->toBe(['heights' => ['a' => 40.0, 'b' => 15.0], 'sources' => ['emapa', 'overture']]);
});

it('falls back to floors times floor height', function () {
    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58, null, 7)]))
        ->toBe(['heights' => ['a' => 21.0], 'sources' => ['overture', 'param:floor_height']]);
});

it('ignores non-positive heights and an unset assumed height', function () {
    DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => null]);  // seed P1 ima 6,0; prije prvog čitanja Parameters

    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58), RoofFixtures::sectorHit(180, 'b', 30, 0.0, 0)]))
        ->toBe(['heights' => [], 'sources' => []]);
});

it('marks the assumed height as its own source', function () {
    DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => 20]);  // prije prvog čitanja Parameters

    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58)]))
        ->toBe(['heights' => ['a' => 20.0], 'sources' => ['param:assumed_building_height']]);
});

it('takes a cached eMapa building without an Overture pair by rule 1 or rule 4', function () {
    $hits = [
        RoofFixtures::sectorHit(90, 'emapa:900002', 40, null, null, 900002, 9.5),
        RoofFixtures::sectorHit(180, 'emapa:900003', 50, null, null, 900003, null),
    ];

    expect(app(NeighborHeights::class)->resolve($hits))
        ->toBe(['heights' => ['emapa:900002' => 9.5, 'emapa:900003' => 6.0], 'sources' => ['emapa', 'param:assumed_building_height']]);
});

it('passes over a non-positive eMapa or Overture height to the next rule', function () {
    $hits = [
        RoofFixtures::sectorHit(90, 'a', 58, 12.0, null, 900001, 0.0),
        RoofFixtures::sectorHit(180, 'b', 30, -3.0, 4),
    ];

    expect(app(NeighborHeights::class)->resolve($hits))
        ->toBe(['heights' => ['a' => 12.0, 'b' => 12.0], 'sources' => ['overture', 'param:floor_height']]);
});

it('uses the assumed height when floors are known but the floor height is unset', function () {
    DB::table('parameters')->where('key', 'floor_height')->update(['value' => null]);  // before Parameters is first read

    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58, null, 7)]))
        ->toBe(['heights' => ['a' => 6.0], 'sources' => ['param:assumed_building_height']]);
});

it('keeps the first-appearance order of buildings and sorts all four sources', function () {
    $hits = [
        RoofFixtures::sectorHit(10, 'd', 90),
        RoofFixtures::sectorHit(20, 'c', 70, null, 2),
        RoofFixtures::sectorHit(30, 'b', 50, 15.0),
        RoofFixtures::sectorHit(40, 'a', 30, null, null, 900001, 40.0),
        RoofFixtures::sectorHit(50, 'd', 80),
    ];

    expect(app(NeighborHeights::class)->resolve($hits))
        ->toBe([
            'heights' => ['d' => 6.0, 'c' => 6.0, 'b' => 15.0, 'a' => 40.0],
            'sources' => ['emapa', 'overture', 'param:assumed_building_height', 'param:floor_height'],
        ]);
});

it('returns nothing for no neighbours', function () {
    expect(app(NeighborHeights::class)->resolve([]))->toBe(['heights' => [], 'sources' => []]);
});

it('never calls eMapa', function () {
    $this->mock(EmapaClient::class, function (MockInterface $mock): void {
        $mock->shouldNotReceive('buildingAt');
        $mock->shouldNotReceive('parcelAt');
    });

    expect(app(NeighborHeights::class)->resolve([
        RoofFixtures::sectorHit(90, 'a', 58),
        RoofFixtures::sectorHit(180, 'emapa:900002', 40, null, null, 900002, null),
    ]))->toBe(['heights' => ['a' => 6.0, 'emapa:900002' => 6.0], 'sources' => ['param:assumed_building_height']]);
});
