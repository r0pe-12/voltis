<?php

use App\Contracts\BuildingRepository;
use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use App\Contracts\EmapaClient;
use App\Models\BuildingEmapa;
use App\Support\Geo;
use Carbon\CarbonImmutable;
use Database\Seeders\MontenegroBorderSeeder;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Buildings\BuildingFixtures;

beforeEach(function (): void {
    $this->seed(MontenegroBorderSeeder::class);
    $this->emapa = $this->mock(EmapaClient::class);
    $this->repository = app(BuildingRepository::class);
    $this->showcase = new EmapaBuilding(
        173393,
        '2090/144',
        'PODGORICA III',
        'Podgorica',
        159.93,
        12.0,
        'g',
        BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()),
    );
    $this->parcel = new EmapaParcel(
        98765,
        '2090/144',
        'PODGORICA III',
        'Podgorica',
        BuildingFixtures::rectangle(19.27705, 42.43205, 19.27745, 42.43245),
    );
});

it('prefers the eMapa building and stores it lazily', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-06 10:00:00', 'UTC'));
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturn($this->showcase);
    $this->emapa->shouldReceive('parcelAt')->once()->with(42.43226, 19.27724)->andReturn($this->parcel);

    $building = $this->repository->at(42.43226, 19.27724);

    expect($building->source)->toBe('emapa')
        ->and($building->emapaId)->toBe(173393)
        ->and($building->buildingId)->toBeNull()
        ->and($building->areaM2)->toBe(159.93)
        ->and($building->heightM)->toBe(12.0)
        ->and($building->roofCode)->toBe('g')
        ->and($building->numFloors)->toBeNull()
        ->and($building->roofShape)->toBeNull()
        ->and($building->roofDirectionDeg)->toBeNull()
        ->and($building->buildingClass)->toBeNull()
        ->and($building->geometry['type'])->toBe('Polygon')
        ->and($building->geometry['coordinates'][0][0])->toEqualWithDelta([19.2772361, 42.4323531], 1e-7)
        ->and($building->parcel)->toBe(['id' => 98765, 'parcel_no' => '2090/144', 'cadastral_municipality' => 'PODGORICA III', 'municipality' => 'Podgorica']);

    $area = DB::getQueryGrammar()->getValue(Geo::areaM2());
    $stored = DB::table('buildings_emapa')
        ->where('id', 173393)
        ->selectRaw("parcel_no, cadastral_municipality, municipality, area_m2, height_m, roof_code, ST_SRID(geom) as srid, ST_GeometryType(geom) as geometry_type, {$area} as geometry_area_m2, ST_Y(ST_Centroid(geom)) as centroid_lat, ST_X(ST_Centroid(geom)) as centroid_lng")
        ->sole();
    $point = DB::getQueryGrammar()->getValue(Geo::point(42.43226, 19.27724));
    $storedParcel = DB::table('parcels')->where('id', 98765)->whereRaw("ST_Contains(geom, {$point})")->first();

    expect((int) $stored->srid)->toBe(4326)
        ->and($stored->geometry_type)->toBe('ST_MultiPolygon')
        ->and((float) $stored->geometry_area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and((float) $stored->centroid_lat)->toEqualWithDelta(42.43226, 0.00005)
        ->and((float) $stored->centroid_lng)->toEqualWithDelta(19.27724, 0.00005)
        ->and($stored->parcel_no)->toBe('2090/144')
        ->and($stored->roof_code)->toBe('g')
        ->and($stored->cadastral_municipality)->toBe('PODGORICA III')
        ->and($stored->municipality)->toBe('Podgorica')
        ->and((float) $stored->area_m2)->toEqualWithDelta(159.93, 0.01)
        ->and((float) $stored->height_m)->toEqualWithDelta(12.0, 0.001)
        ->and(BuildingEmapa::query()->findOrFail(173393)->fetched_at->toDateTimeString())->toBe('2026-12-06 10:00:00')
        ->and($storedParcel)->not->toBeNull()
        ->and($storedParcel->parcel_no)->toBe('2090/144')
        ->and($storedParcel->cadastral_municipality)->toBe('PODGORICA III')
        ->and($storedParcel->municipality)->toBe('Podgorica');
});

it('takes the parcel from the building when eMapa has no parcel', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturn($this->showcase);
    $this->emapa->shouldReceive('parcelAt')->once()->with(42.43226, 19.27724)->andReturnNull();

    $building = $this->repository->at(42.43226, 19.27724);

    expect($building->source)->toBe('emapa')
        ->and($building->parcel)->toBe(['id' => null, 'parcel_no' => '2090/144', 'cadastral_municipality' => 'PODGORICA III', 'municipality' => 'Podgorica']);
    $this->assertDatabaseEmpty('parcels');
    $this->assertDatabaseCount('buildings_emapa', 1);
});

it('falls back to Overture when eMapa has nothing', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturnNull();
    $this->emapa->shouldNotReceive('parcelAt');
    BuildingFixtures::insertOverture('ovt-showcase', BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()), [
        'height' => 12.5,
        'num_floors' => 4,
        'roof_shape' => 'gabled',
        'roof_direction' => 144.0,
        'class' => 'apartments',
    ]);

    $building = $this->repository->at(42.43226, 19.27724);

    expect($building->source)->toBe('overture')
        ->and($building->buildingId)->toBe('ovt-showcase')
        ->and($building->emapaId)->toBeNull()
        ->and($building->areaM2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($building->heightM)->toBe(12.5)
        ->and($building->numFloors)->toBe(4)
        ->and($building->roofShape)->toBe('gabled')
        ->and($building->roofDirectionDeg)->toBe(144.0)
        ->and($building->roofCode)->toBeNull()
        ->and($building->parcel)->toBeNull()
        ->and($building->buildingClass)->toBe('apartments')
        ->and($building->geometry['type'])->toBe('Polygon')
        ->and($building->geometry['coordinates'][0][0])->toEqualWithDelta([19.2772361, 42.4323531], 1e-7);
    $this->assertDatabaseEmpty('buildings_emapa');
});

it('leaves unknown Overture attributes null', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturnNull();
    BuildingFixtures::insertOverture('ovt-unknown', BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()));

    $building = $this->repository->at(42.43226, 19.27724);

    expect($building->source)->toBe('overture')
        ->and($building->buildingId)->toBe('ovt-unknown')
        ->and($building->heightM)->toBeNull()
        ->and($building->numFloors)->toBeNull()
        ->and($building->roofShape)->toBeNull()
        ->and($building->roofDirectionDeg)->toBeNull()
        ->and($building->buildingClass)->toBeNull()
        ->and($building->areaM2)->toEqualWithDelta(159.93, 159.93 * 0.02);
});

it('returns the clicked part of a multi-part building as a Polygon', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.44005, 19.2807)->andReturnNull();
    BuildingFixtures::insertOverture('ovt-multi', [
        'type' => 'MultiPolygon',
        'coordinates' => [
            BuildingFixtures::rectangle(19.2800, 42.4400, 19.2804, 42.4401)['coordinates'],
            BuildingFixtures::rectangle(19.2806, 42.4400, 19.2808, 42.4401)['coordinates'],
        ],
    ]);

    $building = $this->repository->at(42.44005, 19.2807);

    $wholeArea = (float) DB::table('buildings')->where('id', 'ovt-multi')->select(Geo::areaM2())->value('st_area');

    expect($building->buildingId)->toBe('ovt-multi')
        ->and($building->geometry)->toEqualWithDelta(BuildingFixtures::rectangle(19.2806, 42.4400, 19.2808, 42.4401), 1e-7)
        ->and(array_keys($building->geometry))->toBe(['type', 'coordinates'])
        ->and($building->areaM2)->toBeLessThan($wholeArea);
});

it('returns the largest part when no part of a multi-part eMapa building contains the point', function (array $parts): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.44005, 19.2805)->andReturn(new EmapaBuilding(
        173394,
        '2090/145',
        'PODGORICA III',
        'Podgorica',
        120.0,
        null,
        null,
        ['type' => 'MultiPolygon', 'coordinates' => array_map(fn (array $part): array => $part['coordinates'], $parts)],
    ));
    $this->emapa->shouldReceive('parcelAt')->once()->with(42.44005, 19.2805)->andReturnNull();

    $building = $this->repository->at(42.44005, 19.2805);

    expect($building->source)->toBe('emapa')
        ->and($building->geometry)->toEqualWithDelta(BuildingFixtures::rectangle(19.2800, 42.4400, 19.2804, 42.4401), 1e-7);
})->with([
    'largest part first' => [fn (): array => [
        BuildingFixtures::rectangle(19.2800, 42.4400, 19.2804, 42.4401),
        BuildingFixtures::rectangle(19.2806, 42.4400, 19.2808, 42.4401),
    ]],
    'largest part last' => [fn (): array => [
        BuildingFixtures::rectangle(19.2806, 42.4400, 19.2808, 42.4401),
        BuildingFixtures::rectangle(19.2800, 42.4400, 19.2804, 42.4401),
    ]],
]);

it('picks the smallest building when Overture outlines overlap', function (): void {
    $this->emapa->shouldReceive('buildingAt')->twice()->andReturnNull();
    BuildingFixtures::insertOverture('ovt-big', BuildingFixtures::rectangle(19.2800, 42.4400, 19.2810, 42.4410));
    BuildingFixtures::insertOverture('ovt-small', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));

    $inBoth = $this->repository->at(42.4405, 19.2805);
    $inBigOnly = $this->repository->at(42.4402, 19.2802);

    expect($inBoth->buildingId)->toBe('ovt-small')
        ->and($inBigOnly->buildingId)->toBe('ovt-big');
});

it('picks the smaller id when overlapping Overture outlines are equal', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->andReturnNull();
    BuildingFixtures::insertOverture('ovt-b', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));
    BuildingFixtures::insertOverture('ovt-a', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));

    $building = $this->repository->at(42.4405, 19.2805);

    expect($building->buildingId)->toBe('ovt-a');
});

it('returns null when nothing is at the point', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturnNull();
    $this->emapa->shouldNotReceive('parcelAt');

    expect($this->repository->at(42.43226, 19.27724))->toBeNull();
});

it('does not ask eMapa about points outside Montenegro', function (): void {
    $this->emapa->shouldNotReceive('buildingAt');
    $this->emapa->shouldNotReceive('parcelAt');
    BuildingFixtures::insertOverture('ovt-dubrovnik', BuildingFixtures::rectangle(18.0940, 42.6505, 18.0948, 42.6509));

    $building = $this->repository->at(42.6507, 18.0944);

    expect($building->source)->toBe('overture')
        ->and($building->buildingId)->toBe('ovt-dubrovnik');
});

it('asks eMapa when the border table is empty', function (): void {
    DB::table('montenegro_border')->delete();
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturnNull();

    expect($this->repository->at(42.43226, 19.27724))->toBeNull();
});

it('keeps one eMapa row per building across clicks', function (): void {
    $this->emapa->shouldReceive('buildingAt')->twice()->andReturn($this->showcase);
    $this->emapa->shouldReceive('parcelAt')->twice()->andReturn($this->parcel);

    $this->repository->at(42.43226, 19.27724);
    $this->repository->at(42.43230, 19.27725);

    $this->assertDatabaseCount('buildings_emapa', 1);
    $this->assertDatabaseCount('parcels', 1);
});

it('picks the building of the clicked tile when the clicked point lies behind it', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()
        ->withArgs(fn (float $lat, float $lng): bool => $lat > 42.4404 && $lat < 42.4406 && $lng > 19.2804 && $lng < 19.2806)
        ->andReturnNull();
    BuildingFixtures::insertOverture('ovt-tall', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));

    $building = $this->repository->at(42.4410, 19.2805, 'ovt-tall');

    expect($building->source)->toBe('overture')
        ->and($building->buildingId)->toBe('ovt-tall');
});

it('keeps the building of the clicked tile over a smaller one at the point', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.4405, 19.2805)->andReturnNull();
    BuildingFixtures::insertOverture('ovt-big', BuildingFixtures::rectangle(19.2800, 42.4400, 19.2810, 42.4410));
    BuildingFixtures::insertOverture('ovt-small', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));

    expect($this->repository->at(42.4405, 19.2805, 'ovt-big')->buildingId)->toBe('ovt-big');
});

it('falls back to the clicked point when the tile building is unknown', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.4405, 19.2805)->andReturnNull();
    BuildingFixtures::insertOverture('ovt-here', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));

    expect($this->repository->at(42.4405, 19.2805, 'ovt-gone')->buildingId)->toBe('ovt-here');
});
