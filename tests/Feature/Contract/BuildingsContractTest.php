<?php

use App\Contracts\EmapaClient;
use App\Models\Building;
use App\Support\Geo;
use Database\Factories\RoofFactory;
use Database\Seeders\MontenegroBorderSeeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Mockery\MockInterface;

it('answers with the eMapa building in the shape of buildings-at.emapa.json', function (): void {
    $this->seed(MontenegroBorderSeeder::class);
    Http::fake([
        'emapa.me/api/parcele/at?layer=objekti*' => Http::response(File::json(base_path('tests/Fixtures/sources/emapa_objekti_at.json'), JSON_THROW_ON_ERROR)),
        'emapa.me/api/parcele/at?layer=parcele*' => Http::response(File::json(base_path('tests/Fixtures/sources/emapa_parcele_at.json'), JSON_THROW_ON_ERROR)),
    ]);

    $response = $this->getJson(route('api.buildings.at', ['lat' => 42.43223, 'lng' => 19.27727]));

    $response->assertOk();
    expectMatchesContract($response, 'buildings-at.emapa.json');
})->skip('tok: buildings-import');

it('answers with the Overture building in the shape of buildings-at.overture.json', function (): void {
    $this->mock(EmapaClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('buildingAt', 'parcelAt')->andReturnNull();
    });
    Building::factory()->create([
        'id' => 'ovt-showcase',
        'geom' => Geo::multi(Geo::fromGeoJson(['type' => 'Polygon', 'coordinates' => [RoofFactory::SHOWCASE_OUTLINE]])),
        'class' => 'apartments',
        'height' => 12.5,
        'num_floors' => 4,
        'roof_shape' => 'gabled',
        'roof_direction' => 144.0,
    ]);

    $response = $this->getJson(route('api.buildings.at', ['lat' => 42.43223, 'lng' => 19.27727]));

    $response->assertOk();
    expectMatchesContract($response, 'buildings-at.overture.json');
})->skip('tok: buildings-import');
