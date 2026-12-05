<?php

use App\Models\Assessment;
use App\Models\BuildingEmapa;
use App\Support\Geo;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;

/**
 * Writes the buildings_emapa row 173393 (eMapa building of roof 2090/144: parcel, cadastral
 * municipality and municipality for pack.json) from tests/Fixtures/sources/emapa_objekti_at.json.
 */
beforeEach(function (): void {
    $building = File::json(base_path('tests/Fixtures/sources/emapa_objekti_at.json'), JSON_THROW_ON_ERROR)['features'][0];

    BuildingEmapa::factory()->create([
        'id' => $building['id'],
        'parcel_no' => $building['properties']['Broj_parcele'],
        'cadastral_municipality' => $building['properties']['Katastarska_opština'],
        'municipality' => $building['properties']['Opština'],
        'area_m2' => (float) $building['properties']['Površina'],
        'height_m' => $building['properties']['h'],
        'roof_code' => $building['properties']['hs'],
        'geom' => Geo::multi(Geo::fromWebMercatorGeoJson($building['geometry'])),
    ]);
});

it('assesses the contract request in the shape of assess.json', function (): void {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    Http::fake([
        're.jrc.ec.europa.eu/api/v5_3/printhorizon*' => Http::response(File::json(base_path('tests/Fixtures/sources/pvgis_horizon.json'), JSON_THROW_ON_ERROR)),
        're.jrc.ec.europa.eu/api/v5_3/PVcalc*' => Http::response(File::json(base_path('tests/Fixtures/sources/pvgis_roof.json'), JSON_THROW_ON_ERROR)),
    ]);

    $response = $this->postJson(route('api.assess'), File::json(resource_path('js/fixtures/assess.request.json'), JSON_THROW_ON_ERROR));

    $response->assertOk();
    expectMatchesContract($response, 'assess.json');
})->skip('tok: pvgis-assess');

/**
 * The answer names the source of every parameter it used, so the parameters table must hold them.
 */
it('shows a stored assessment in the shape of assess.json', function (): void {
    $this->seed(ParametersSeeder::class);
    $assessment = Assessment::factory()->showcase()->create();

    $response = $this->getJson(route('api.assessments.show', $assessment));

    $response->assertOk();
    expectMatchesContract($response, 'assess.json');
})->skip('tok: pvgis-assess');

/**
 * cedis_decision_days and the source of every parameter come from the parameters table.
 */
it('returns the pack fields of an assessment in the shape of pack.json', function (): void {
    $this->seed(ParametersSeeder::class);
    $assessment = Assessment::factory()->showcase()->create();

    $response = $this->getJson(route('api.assessments.pack', $assessment));

    $response->assertOk();
    expectMatchesContract($response, 'pack.json');
})->skip('tok: pvgis-assess');
