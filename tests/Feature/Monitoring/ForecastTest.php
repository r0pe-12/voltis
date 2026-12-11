<?php

use App\Models\Calibration;
use App\Models\Roof;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Monitoring\MonitoringFixtures;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T09:45:49Z'));
    $this->seed(ParametersSeeder::class);
    $this->roof = Roof::factory()->showcase()->create([
        'forecast_fetched_at' => '2026-12-04T09:45:49Z',
        'satellite_fetched_at' => '2026-12-04T09:45:49Z',
    ]);
    $this->actingAs($this->roof->user);
});

/**
 * GET /api/roofs/{roof}/forecast of the showcase roof.
 */
function getForecast(): TestResponse
{
    return test()->getJson(route('api.roofs.forecast', ['roof' => test()->roof->id]));
}

it('returns today and tomorrow from the real forecast', function (): void {
    MonitoringFixtures::seedRealForecast($this->roof->id);

    $response = getForecast()->assertOk();

    expect($response->json('days'))->toHaveCount(2)
        ->and($response->json('days.0.day'))->toBe('2026-12-04')
        ->and($response->json('days.0.hours'))->toHaveCount(24)
        ->and($response->json('days.0.hours.0.start'))->toBe('2026-12-03T23:00:00Z')
        ->and($response->json('days.0.hours.11.kwh'))->toEqualWithDelta(1.75, 0.001)
        ->and($response->json('days.0.total_kwh'))->toEqual(['value' => 9.95, 'unit' => 'kWh', 'src' => 'open-meteo-forecast'])
        ->and($response->json('days.0.best_hours.start'))->toBe('2026-12-04T10:00:00Z')
        ->and($response->json('days.0.best_hours.end'))->toBe('2026-12-04T13:00:00Z')
        ->and($response->json('days.0.best_hours.kwh'))->toEqualWithDelta(5.321, 0.001)
        ->and($response->json('days.1.day'))->toBe('2026-12-05')
        ->and($response->json('days.1.total_kwh.value'))->toEqualWithDelta(10.72, 0.001)
        ->and($response->json('days.1.best_hours.start'))->toBe('2026-12-05T10:00:00Z')
        ->and($response->json('days.1.best_hours.kwh'))->toEqualWithDelta(5.592, 0.001)
        ->and($response->json('calibration_k.value'))->toBeNull()
        ->and($response->json('refreshed_at.forecast'))->toBe('2026-12-04T09:45:49Z')
        ->and($response->json('sources'))->toHaveKeys(['open-meteo-forecast', 'voltis']);
    expectMatchesContract($response, 'forecast.json');
});

it('corrects the forecast with the roof factor', function (): void {
    MonitoringFixtures::seedRealForecast($this->roof->id);
    Calibration::query()->create([
        'roof_id' => $this->roof->id, 'k' => 0.92, 'window_days' => 21,
        'deviation_before_pct' => 9.1, 'deviation_after_pct' => 2.4, 'computed_at' => '2026-12-04T02:00:00Z',
    ]);

    $response = getForecast()->assertOk();

    expect($response->json('calibration_k.value'))->toEqualWithDelta(0.92, 0.001)
        ->and($response->json('days.0.hours.11.kwh'))->toEqualWithDelta(1.61, 0.001)
        ->and($response->json('days.0.total_kwh.value'))->toEqualWithDelta(9.15, 0.001)
        ->and($response->json('days.1.total_kwh.value'))->toEqualWithDelta(9.86, 0.001)
        ->and($response->json('days.0.best_hours.kwh'))->toEqualWithDelta(4.895, 0.001);
});

it('leaves the total empty for an incomplete day', function (): void {
    MonitoringFixtures::seedRealForecast($this->roof->id);
    DB::table('hourly_series')->where('roof_id', $this->roof->id)->where('ts', '2026-12-05 23:00:00+00')->delete();

    $response = getForecast()->assertOk();

    expect($response->json('days.1.hours'))->toHaveCount(23)
        ->and($response->json('days.1.total_kwh.value'))->toBeNull()
        ->and($response->json('days.1.best_hours.start'))->toBe('2026-12-05T10:00:00Z');
});

it('keeps an hour without expected kwh as a gap', function (): void {
    MonitoringFixtures::seedRealForecast($this->roof->id);
    MonitoringFixtures::hour($this->roof->id, '2026-12-04T12:00:00Z', ['kwh_expected' => null]);

    $response = getForecast()->assertOk();

    expect($response->json('days.0.hours.12.kwh'))->toBeNull()
        ->and($response->json('days.0.total_kwh.value'))->toBeNull()
        ->and($response->json('days.0.best_hours.start'))->toBe('2026-12-04T08:00:00Z')
        ->and($response->json('days.0.best_hours.end'))->toBe('2026-12-04T11:00:00Z')
        ->and($response->json('days.0.best_hours.kwh'))->toEqualWithDelta(4.155, 0.001);
    expectMatchesContract($response, 'forecast.json');
});

it('answers with empty days before the first fetch', function (): void {
    $this->roof->update(['forecast_fetched_at' => null, 'satellite_fetched_at' => null]);

    $response = getForecast()->assertOk();

    expect($response->json('days'))->toHaveCount(2);

    foreach ([0, 1] as $index) {
        expect($response->json("days.{$index}.hours"))->toBe([])
            ->and($response->json("days.{$index}.total_kwh.value"))->toBeNull()
            ->and($response->json("days.{$index}.best_hours"))->toBeNull();
    }

    expect($response->json('refreshed_at.forecast'))->toBeNull();
});

it('hides the roof from anyone but its owner', function (): void {
    $this->actingAs(User::factory()->create());
    getForecast()->assertNotFound();

    $this->actingAs($this->roof->user);
    $this->getJson('/api/roofs/abc/forecast')->assertNotFound();

    auth()->forgetGuards();
    getForecast()->assertUnauthorized();
});
