<?php

use App\Contracts\BuildingRepository;
use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use App\Contracts\EmapaClient;
use Database\Seeders\MontenegroBorderSeeder;
use Tests\Feature\Buildings\BuildingFixtures;

beforeEach(function (): void {
    $this->seed(MontenegroBorderSeeder::class);
    $this->emapa = $this->mock(EmapaClient::class);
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

it('answers with the eMapa building', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturn($this->showcase);
    $this->emapa->shouldReceive('parcelAt')->once()->with(42.43226, 19.27724)->andReturn($this->parcel);

    $response = $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724');

    $response->assertOk()
        ->assertJsonPath('source', 'emapa')
        ->assertJsonPath('emapa_id', 173393)
        ->assertJsonPath('building_id', null)
        ->assertJsonPath('area_m2', ['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa'])
        ->assertJsonPath('height_m.value', 12)
        ->assertJsonPath('height_m.src', 'emapa')
        ->assertJsonPath('roof_code', 'g')
        ->assertJsonPath('num_floors', null)
        ->assertJsonPath('parcel.parcel_no', '2090/144')
        ->assertJsonPath('parcel', ['id' => 98765, 'parcel_no' => '2090/144', 'cadastral_municipality' => 'PODGORICA III', 'municipality' => 'Podgorica'])
        ->assertJsonPath('geometry.type', 'Polygon');
    expectMatchesContract($response, 'buildings-at.emapa.json');
    expect($response->json('sources.emapa.needs_source'))->toBeBool()
        ->and(array_keys($response->json('sources')))->toBe(['emapa']);
});

it('answers with the Overture building', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturnNull();
    $this->emapa->shouldNotReceive('parcelAt');
    BuildingFixtures::insertOverture('ovt-showcase', BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()), [
        'height' => 12.5,
        'num_floors' => 4,
        'roof_shape' => 'gabled',
        'roof_direction' => 144.0,
        'class' => 'apartments',
    ]);

    $response = $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724');

    $response->assertOk()
        ->assertJsonPath('source', 'overture')
        ->assertJsonPath('building_id', 'ovt-showcase')
        ->assertJsonPath('building_class', 'apartments')
        ->assertJsonPath('area_m2.src', 'voltis')
        ->assertJsonPath('area_m2.unit', 'm²')
        ->assertJsonPath('height_m', ['value' => 12.5, 'unit' => 'm', 'src' => 'overture'])
        ->assertJsonPath('num_floors', ['value' => 4, 'src' => 'overture'])
        ->assertJsonPath('roof_direction_deg.unit', '°')
        ->assertJsonPath('parcel', null);
    expectMatchesContract($response, 'buildings-at.overture.json');
    expect($response->json('area_m2.value'))->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and(array_keys($response->json('sources')))->toBe(['overture', 'voltis']);
});

it('returns null for what the Overture building does not know', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->andReturnNull();
    BuildingFixtures::insertOverture('ovt-bare', BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()));

    $response = $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724');

    $response->assertOk()
        ->assertJsonPath('source', 'overture')
        ->assertJsonPath('building_id', 'ovt-bare')
        ->assertJsonPath('area_m2.src', 'voltis');
    expect($response->json())->toHaveKeys(['building_class', 'height_m', 'num_floors', 'roof_shape', 'roof_direction_deg'])
        ->and($response->json('building_class'))->toBeNull()
        ->and($response->json('height_m'))->toBeNull()
        ->and($response->json('num_floors'))->toBeNull()
        ->and($response->json('roof_shape'))->toBeNull()
        ->and($response->json('roof_direction_deg'))->toBeNull()
        ->and(array_keys($response->json('sources')))->toBe(['overture', 'voltis']);
});

it('returns a null height when eMapa does not know it', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->andReturn(new EmapaBuilding(
        173393,
        '2090/144',
        'PODGORICA III',
        'Podgorica',
        159.93,
        null,
        null,
        BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()),
    ));
    $this->emapa->shouldReceive('parcelAt')->once()->andReturnNull();

    $response = $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724');

    $response->assertOk()
        ->assertJsonPath('source', 'emapa')
        ->assertJsonPath('area_m2.src', 'emapa');
    expect($response->json())->toHaveKeys(['height_m', 'roof_code'])
        ->and($response->json('height_m'))->toBeNull()
        ->and($response->json('roof_code'))->toBeNull()
        ->and(array_keys($response->json('sources')))->toBe(['emapa']);
});

it('answers with the building of the clicked tile', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->andReturnNull();
    BuildingFixtures::insertOverture('ovt-tall', BuildingFixtures::rectangle(19.2804, 42.4404, 19.2806, 42.4406));

    $this->getJson('/api/buildings/at?lat=42.4410&lng=19.2805&building_id=ovt-tall')
        ->assertOk()
        ->assertJsonPath('source', 'overture')
        ->assertJsonPath('building_id', 'ovt-tall');
});

it('rejects a building id that is not a short string', function (): void {
    $this->emapa->shouldNotReceive('buildingAt');

    $this->getJson('/api/buildings/at?lat=42.4410&lng=19.2805&building_id='.str_repeat('a', 256))
        ->assertUnprocessable()
        ->assertOnlyJsonValidationErrors(['building_id']);
});

it('says in Montenegrin that there is no building', function (): void {
    $this->emapa->shouldReceive('buildingAt')->once()->with(42.43226, 19.27724)->andReturnNull();

    $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724')
        ->assertNotFound()
        ->assertExactJson(['message' => 'Ovdje nema ucrtane zgrade.']);
});

it('rejects bad coordinates', function (string $query, string $field): void {
    $this->emapa->shouldNotReceive('buildingAt');
    $this->emapa->shouldNotReceive('parcelAt');

    $this->getJson('/api/buildings/at?'.$query)
        ->assertUnprocessable()
        ->assertOnlyJsonValidationErrors([$field]);
})->with([
    'missing longitude' => ['lat=42.43226', 'lng'],
    'latitude not a number' => ['lat=abc&lng=19.27', 'lat'],
    'latitude above 90' => ['lat=91&lng=19.27', 'lat'],
    'longitude below -180' => ['lat=42.4&lng=-181', 'lng'],
]);

it('names the coordinates in Montenegrin', function (): void {
    $this->emapa->shouldNotReceive('buildingAt');

    $this->getJson('/api/buildings/at?lat=91&lng=-181')
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['lat' => 'geografska širina', 'lng' => 'geografska dužina']);
});

it('is throttled at 60 requests a minute', function (): void {
    $this->mock(BuildingRepository::class)->shouldReceive('at')->times(60)->andReturnNull();

    foreach (range(1, 60) as $request) {
        $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724')->assertNotFound();
    }

    $this->getJson('/api/buildings/at?lat=42.43226&lng=19.27724')->assertTooManyRequests();
});
