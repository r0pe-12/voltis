<?php

use App\Services\Roof\NeighborSectors;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Roof\Support\RoofFixtures;

it('finds a tower due east in exactly one sector', function () {
    $id = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)
        ->and($hits[0]->directionDeg)->toBe(90)
        ->and($hits[0]->buildingId)->toBe($id)
        ->and($hits[0]->distanceM)->toEqualWithDelta(58.0, 0.1)
        ->and($hits[0]->heightM)->toBe(32.0)
        ->and($hits[0]->emapaId)->toBeNull();
});

it('keeps a tower due north in the sector across north', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 0, 60, 4), height: 32.0);

    expect(collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null))->pluck('directionDeg')->all())->toBe([0]);
});

it('spreads a wide neighbour over several sectors', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 30, 10), height: 20.0);

    $hits = collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null));

    expect($hits->pluck('directionDeg')->all())->toBe([80, 90, 100])
        ->and($hits[0]->distanceM)->toEqualWithDelta(25.1, 0.1)
        ->and($hits[1]->distanceM)->toEqualWithDelta(25.0, 0.1)
        ->and($hits[2]->distanceM)->toEqualWithDelta(25.1, 0.1);
});

it('respects the radius edge', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 149, 4), height: 32.0);
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 270, 160, 4), height: 32.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)->and($hits[0]->distanceM)->toEqualWithDelta(147.0, 0.2);
});

it('never counts the roof building as a neighbour', function () {
    RoofFixtures::insertOverture(RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0), height: 12.0);          // sadrži centroid
    $tower = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    expect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, $tower, null))->toBe([]);
});

it('reads eMapa heights already stored and excludes the roof by its eMapa id', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900001, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)                                                   // par se ne broji dvaput
        ->and($hits[0]->buildingId)->not->toStartWith('emapa:')
        ->and($hits[0]->emapaId)->toBe(900001)
        ->and($hits[0]->emapaHeightM)->toBe(40.0)
        ->and(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, 900001))->toBe([]);
});

it('counts a stored eMapa building that Overture lacks', function () {
    RoofFixtures::insertEmapa(900003, RoofFixtures::squareAt(42.44, 19.26, 180, 40, 6), 20.0);
    RoofFixtures::insertEmapa(900004, RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0), 9.0);   // sadrži centroid krova

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)
        ->and($hits[0]->directionDeg)->toBe(180)
        ->and($hits[0]->buildingId)->toBe('emapa:900003')
        ->and($hits[0]->distanceM)->toEqualWithDelta(37.0, 0.1)
        ->and($hits[0]->heightM)->toBeNull()
        ->and($hits[0]->numFloors)->toBeNull()
        ->and($hits[0]->emapaId)->toBe(900003)
        ->and($hits[0]->emapaHeightM)->toBe(20.0)
        ->and(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, 900003))->toBe([]);
});

it('knows where building data exists', function () {
    config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52']);
    $sectors = app(NeighborSectors::class);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeFalse();                        // prazna tabela

    RoofFixtures::insertEmapa(900005, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 20.0);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeFalse();                        // keširana eMapa nije pokrivenost

    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeTrue()
        ->and($sectors->hasBuildingData(42.82291, 19.52117))->toBeFalse();          // Kolašin, van okvira zadatog u testu

    config(['voltis.import_bbox' => '']);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeFalse();
});

// Extra checks beyond the plan's examples.

it('returns the point on the neighbour surface and the Overture floors', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0, numFloors: 10);
    [$centreLng, $centreLat] = RoofFixtures::offset(42.44, 19.26, 60, 0);

    $hit = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null)[0];

    expect($hit->numFloors)->toBe(10)
        ->and($hit->emapaHeightM)->toBeNull()
        ->and($hit->pointLat)->toEqualWithDelta($centreLat, 0.00002)                // within the 4 m square
        ->and($hit->pointLng)->toEqualWithDelta($centreLng, 0.00003);
});

it('sorts hits by sector, then distance, then building id', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 100, 4), height: 20.0, id: 'a-far');
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 20.0, id: 'b-near');
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 0, 80, 4), height: 20.0, id: 'c-north');
    RoofFixtures::insertEmapa(900006, RoofFixtures::squareAt(42.44, 19.26, 0, 80, 4), 20.0);         // pair of c-north
    RoofFixtures::insertEmapa(900007, RoofFixtures::squareAt(42.44, 19.26, 180, 60, 4), 9.0);

    $hits = collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null));

    expect($hits->map(fn ($hit) => [$hit->directionDeg, $hit->buildingId])->all())
        ->toBe([[0, 'c-north'], [90, 'b-near'], [90, 'a-far'], [180, 'emapa:900007']]);
});

it('keeps an attached neighbour behind a shared wall', function () {
    RoofFixtures::insertOverture(RoofFixtures::rectangle(42.44, 19.26, 10, 10, 0), height: 9.0);          // roof building
    $attached = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 10, 10), height: 15.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect(collect($hits)->pluck('buildingId')->unique()->all())->toBe([$attached])
        ->and(collect($hits)->pluck('directionDeg')->all())->toContain(90)
        ->and(collect($hits)->firstWhere('directionDeg', 90)->distanceM)->toEqualWithDelta(5.0, 0.1);
});

it('excludes only the named Overture building', function () {
    $roof = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 270, 30, 4), height: 9.0);
    $tower = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    expect(collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, $roof, null))->pluck('buildingId')->all())
        ->toBe([$tower]);
});

/**
 * eMapa outlines are cached as delivered, without ST_MakeValid: a "bowtie"
 * 50–60 m east of the roof point whose two edges cross at 55 m, i.e. two
 * triangles.
 *
 * @return array<string, mixed>
 */
function selfCrossingOutlineEast(): array
{
    $corner = fn (float $eastM, float $northM): array => RoofFixtures::offset(42.44, 19.26, $eastM, $northM);

    return ['type' => 'Polygon', 'coordinates' => [[$corner(50, -5), $corner(60, 5), $corner(60, -5), $corner(50, 5), $corner(50, -5)]]];
}

it('reads a stored eMapa outline that crosses itself as its repaired shape', function () {
    RoofFixtures::insertEmapa(900008, selfCrossingOutlineEast(), 18.0);
    $south = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 180, 60, 4), height: 15.0);

    expect(DB::scalar('SELECT ST_IsValid(geom) FROM buildings_emapa WHERE id = 900008'))->toBeFalse();

    $hits = collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null));

    expect($hits->map(fn ($hit) => [$hit->directionDeg, $hit->buildingId])->all())
        ->toBe([[80, 'emapa:900008'], [90, 'emapa:900008'], [100, 'emapa:900008'], [180, $south]])
        ->and($hits[0]->distanceM)->toEqualWithDelta(50.2, 0.1)                     // west triangle, 5° north of east
        ->and($hits[1]->distanceM)->toEqualWithDelta(50.0, 0.1)
        ->and($hits[2]->distanceM)->toEqualWithDelta(50.2, 0.1)
        ->and($hits[1]->emapaId)->toBe(900008)
        ->and($hits[1]->emapaHeightM)->toBe(18.0)
        ->and($hits[3]->distanceM)->toEqualWithDelta(58.0, 0.1);
});

it('still pairs an Overture building inside a self-crossing eMapa outline', function () {
    RoofFixtures::insertEmapa(900009, selfCrossingOutlineEast(), 18.0);
    $inside = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 51.5, 2), height: 15.0);   // in the west triangle

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect(collect($hits)->map(fn ($hit) => [$hit->directionDeg, $hit->buildingId, $hit->emapaId])->all())
        ->toBe([[90, $inside, 900009]])                                                // the pair is not counted twice
        ->and($hits[0]->distanceM)->toEqualWithDelta(50.5, 0.1)
        ->and(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, 900009))->toBe([]);
});

it('rejects a radius that is not a positive finite number', function (float $radius) {
    app(NeighborSectors::class)->scan(42.44, 19.26, $radius, null, null);
})->throws(InvalidArgumentException::class)->with([
    'zero' => [0.0],
    'negative' => [-150.0],
    'infinite' => [INF],
    'not a number' => [NAN],
]);
