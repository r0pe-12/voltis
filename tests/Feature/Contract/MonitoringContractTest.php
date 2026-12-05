<?php

use App\Models\Roof;
use App\Models\User;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\File;
use Tests\Support\ShowcaseSeries;

/**
 * The showcase roof of a signed-in owner at the moment of real-data.json,
 * with its hourly series and both fetch times set.
 */
beforeEach(function (): void {
    $this->travelTo('2026-12-04T09:45:49Z');
    $this->seed(ParametersSeeder::class);
    $user = User::factory()->create();
    $this->roof = Roof::factory()->showcase()->for($user)->create();
    $this->actingAs($user);
    ShowcaseSeries::seed($this->roof);
});

it('forecasts today and tomorrow in the shape of forecast.json', function (): void {
    $response = $this->getJson(route('api.roofs.forecast', ['roof' => $this->roof->id]));

    $response->assertOk();
    expectMatchesContract($response, 'forecast.json');
})->skip('tok: monitoring-api');

/**
 * daily.json is the answer for 19.11.–5.12.: 19.11. has no series yet and 4.12. is today.
 */
it('compares the days in the shape of daily.json', function (): void {
    $response = $this->getJson(route('api.roofs.daily', ['roof' => $this->roof->id, 'from' => '2026-11-19', 'to' => '2026-12-05']));

    $response->assertOk();
    expectMatchesContract($response, 'daily.json');
})->skip('tok: monitoring-api');

it('previews the production csv in the shape of production-preview.json', function (): void {
    $response = $this->postJson(
        route('api.roofs.production', ['roof' => $this->roof->id]),
        File::json(resource_path('js/fixtures/production.request.json'), JSON_THROW_ON_ERROR),
    );

    $response->assertOk();
    expectMatchesContract($response, 'production-preview.json');
})->skip('tok: monitoring-api');
