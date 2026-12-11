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
 * GET /api/roofs/{roof}/daily of the showcase roof.
 *
 * @param  array<string, string>  $query
 */
function getDaily(array $query = []): TestResponse
{
    return test()->getJson(route('api.roofs.daily', ['roof' => test()->roof->id] + $query));
}

it('returns fourteen local days ending tomorrow by default', function (): void {
    MonitoringFixtures::seedRealDaily($this->roof->id);

    $response = getDaily()->assertOk();

    expect($response->json('from'))->toBe('2026-11-22')
        ->and($response->json('to'))->toBe('2026-12-05')
        ->and($response->json('days'))->toHaveCount(14)
        ->and($response->json('days.0'))->toEqual(['day' => '2026-11-22', 'expected_kwh' => 2.56, 'measured_kwh' => 3.94, 'actual_kwh' => null, 'in_progress' => false, 'measured_until' => null])
        ->and($response->json('days.11.expected_kwh'))->toEqualWithDelta(10.84, 0.001)
        ->and($response->json('days.11.measured_kwh'))->toEqualWithDelta(11.8, 0.001)
        ->and($response->json('days.12'))->toEqual(['day' => '2026-12-04', 'expected_kwh' => 9.95, 'measured_kwh' => 1.69, 'actual_kwh' => null, 'in_progress' => true, 'measured_until' => '2026-12-04T09:00:00Z'])
        ->and($response->json('days.13.expected_kwh'))->toEqualWithDelta(10.72, 0.001)
        ->and($response->json('days.13.measured_kwh'))->toBeNull()
        ->and($response->json('layers.expected.src'))->toBe('open-meteo-forecast')
        ->and($response->json('layers.measured.src'))->toBe('open-meteo-satellite')
        ->and($response->json('layers.actual.src'))->toBe('user');
    expectMatchesContract($response, 'daily.json');
});

it('shows actual production next to the model', function (): void {
    MonitoringFixtures::seedRealDaily($this->roof->id);
    MonitoringFixtures::actual($this->roof->id, '2026-12-02', 11.1);

    expect(getDaily()->assertOk()->json('days.10.actual_kwh'))->toEqualWithDelta(11.1, 0.001);
});

it('leaves a past day with missing satellite hours empty', function (): void {
    MonitoringFixtures::seedRealDaily($this->roof->id);
    DB::table('hourly_series')->where('roof_id', $this->roof->id)
        ->whereBetween('ts', ['2026-11-25 00:00:00+00', '2026-11-25 03:00:00+00'])
        ->update(['kwh_measured' => null]);

    $response = getDaily()->assertOk();
    $day = collect($response->json('days'))->firstWhere('day', '2026-11-25');

    expect($day['measured_kwh'])->toBeNull()
        ->and($day['expected_kwh'])->toEqualWithDelta(2.71, 0.001);
    expectMatchesContract($response, 'daily.json');
});

it('honours an explicit range', function (): void {
    expect(getDaily(['from' => '2026-12-01', 'to' => '2026-12-02'])->assertOk()->json('days'))->toHaveCount(2);
});

it('rejects a bad range', function (array $query, string $field): void {
    getDaily($query)->assertUnprocessable()->assertJsonValidationErrors([$field]);
})->with([
    [['from' => '2026-12-05', 'to' => '2026-11-22'], 'to'],
    [['from' => '04.12.2026'], 'from'],
    [['from' => '2025-01-01', 'to' => '2026-12-05'], 'to'],
]);

it('summarises a missing calibration', function (): void {
    $response = getDaily()->assertOk();

    expect($response->json('calibration.k'))->toBe(['value' => null, 'src' => 'voltis'])
        ->and($response->json('calibration.window_days'))->toBeNull()
        ->and($response->json('calibration.usable_days'))->toBe(0)
        ->and($response->json('calibration.computed_at'))->toBeNull()
        ->and($response->json('calibration.min_days.value'))->toEqual(14)
        ->and($response->json('calibration.max_days.value'))->toEqual(30)
        ->and($response->json('calibration.k_min.value'))->toEqualWithDelta(0.6, 0.001)
        ->and($response->json('calibration.k_max.value'))->toEqualWithDelta(1.1, 0.001)
        ->and($response->json('calibration.k_max.src'))->toBe('param:calibration_k_max')
        ->and($response->json('sources'))->toHaveKey('param:calibration_min_days');
});

it('summarises a stored calibration', function (): void {
    Calibration::query()->create([
        'roof_id' => $this->roof->id, 'k' => 0.92, 'window_days' => 21,
        'deviation_before_pct' => 9.1, 'deviation_after_pct' => 2.4, 'computed_at' => '2026-12-04T02:00:00Z',
    ]);
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-29', 3, 10.0, 9.2);

    $response = getDaily()->assertOk();

    expect($response->json('calibration.k.value'))->toEqualWithDelta(0.92, 0.001)
        ->and($response->json('calibration.deviation_before_pct.value'))->toEqualWithDelta(9.1, 0.001)
        ->and($response->json('calibration.deviation_after_pct.value'))->toEqualWithDelta(2.4, 0.001)
        ->and($response->json('calibration.window_days'))->toBe(21)
        ->and($response->json('calibration.usable_days'))->toBe(3)
        ->and($response->json('calibration.computed_at'))->toBe('2026-12-04T02:00:00Z');
});

it('counts entries before tracking as shown but not usable', function (): void {
    MonitoringFixtures::actual($this->roof->id, '2026-11-10', 9.0);

    $response = getDaily(['from' => '2026-11-10', 'to' => '2026-11-10'])->assertOk();

    expect($response->json('days.0.actual_kwh'))->toEqualWithDelta(9.0, 0.001)
        ->and($response->json('days.0.expected_kwh'))->toBeNull()
        ->and($response->json('calibration.usable_days'))->toBe(0);
    expectMatchesContract($response, 'daily.json');
});

it('hides the roof from anyone but its owner', function (): void {
    $this->actingAs(User::factory()->create());
    getDaily()->assertNotFound();

    auth()->forgetGuards();
    getDaily()->assertUnauthorized();
});
