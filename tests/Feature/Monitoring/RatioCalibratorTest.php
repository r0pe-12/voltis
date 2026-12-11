<?php

use App\Contracts\Calibrator;
use App\Exceptions\MissingParameter;
use App\Jobs\RecalibrateRoofs;
use App\Models\Calibration;
use App\Models\Parameter;
use App\Models\Roof;
use App\Services\Monitoring\RatioCalibrator;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Monitoring\MonitoringFixtures;

beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
    $this->travelTo(CarbonImmutable::parse('2026-12-04T09:45:49Z'));
    $this->roof = Roof::factory()->showcase()->create();
    $this->calibrator = app(RatioCalibrator::class);
});

it('computes k against the satellite', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-14', 10, 10.0, 9.0);
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-24', 10, 10.0, 9.4);

    $calibration = $this->calibrator->calibrate($this->roof);

    expect($calibration)->toBeInstanceOf(Calibration::class)
        ->and($calibration->k)->toEqualWithDelta(0.92, 0.001)
        ->and($calibration->window_days)->toBe(20)
        ->and($calibration->deviation_before_pct)->toEqualWithDelta(8.7, 0.001)
        ->and($calibration->deviation_after_pct)->toEqualWithDelta(2.2, 0.001)
        ->and($calibration->computed_at->toIso8601ZuluString())->toBe('2026-12-04T09:45:49Z');

    $stored = Calibration::query()->sole();
    expect($stored->roof_id)->toBe($this->roof->id)
        ->and($stored->k)->toEqualWithDelta(0.92, 0.001)
        ->and($stored->window_days)->toBe(20)
        ->and($stored->deviation_before_pct)->toEqualWithDelta(8.7, 0.001)
        ->and($stored->deviation_after_pct)->toEqualWithDelta(2.2, 0.001)
        ->and($stored->computed_at->toIso8601ZuluString())->toBe('2026-12-04T09:45:49Z');
});

it('does not calibrate with fewer than fourteen usable days', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-20', 13, 10.0, 9.2);

    expect($this->calibrator->calibrate($this->roof))->toBeNull()
        ->and(DB::table('calibrations')->count())->toBe(0);
});

it('removes an old factor when the data no longer suffices', function (): void {
    Calibration::query()->create(['roof_id' => $this->roof->id, 'k' => 0.9, 'window_days' => 14, 'computed_at' => now()->subDay()]);
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-20', 13, 10.0, 9.2);

    expect($this->calibrator->calibrate($this->roof))->toBeNull()
        ->and(DB::table('calibrations')->count())->toBe(0);
});

it('clamps k to the parameter bounds', function (float $actual, float $k, float $before, float $after): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-20', 14, 10.0, $actual);

    $calibration = $this->calibrator->calibrate($this->roof);

    expect($calibration->k)->toEqualWithDelta($k, 0.001)
        ->and($calibration->deviation_before_pct)->toEqualWithDelta($before, 0.001)
        ->and($calibration->deviation_after_pct)->toEqualWithDelta($after, 0.001);
})->with([[5.0, 0.6, 100.0, 20.0], [13.0, 1.1, 23.1, 15.4]]);

it('uses only the last thirty calendar days', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-10-25', 10, 10.0, 5.0);
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-04', 15, 10.0, 9.0);
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-19', 15, 10.0, 9.4);

    $calibration = $this->calibrator->calibrate($this->roof);

    expect($calibration->k)->toEqualWithDelta(0.92, 0.001)
        ->and($calibration->window_days)->toBe(30)
        ->and($this->calibrator->usableDays($this->roof)[0]['day'])->toBe('2026-11-04');
});

it('starts the window thirty days before today', function (string $firstDay, int $usable, ?float $k): void {
    MonitoringFixtures::calibrationDays($this->roof->id, $firstDay, 14, 10.0, 9.2);

    expect($this->calibrator->usableDays($this->roof))->toHaveCount($usable);

    $calibration = $this->calibrator->calibrate($this->roof);

    if ($k === null) {
        expect($calibration)->toBeNull();
    } else {
        expect($calibration?->k)->toEqualWithDelta($k, 0.001);
    }
})->with([['2026-11-03', 13, null], ['2026-11-04', 14, 0.92]]);

it('does not reach for older days when the window has too few', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-10-15', 14, 10.0, 9.2);
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-25', 9, 10.0, 9.2);

    expect($this->calibrator->usableDays($this->roof))->toHaveCount(9)
        ->and($this->calibrator->calibrate($this->roof))->toBeNull()
        ->and(DB::table('calibrations')->count())->toBe(0);
});

it('ignores today, incomplete days and days without series', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-21', 12, 10.0, 9.2);
    MonitoringFixtures::seedDay($this->roof->id, '2026-12-03', 10.0, 10.0, measuredHours: 20);
    MonitoringFixtures::actual($this->roof->id, '2026-12-03', 9.2);
    MonitoringFixtures::actual($this->roof->id, '2026-11-10', 9.0);
    MonitoringFixtures::seedDay($this->roof->id, '2026-12-04', 10.0, 10.0);
    MonitoringFixtures::actual($this->roof->id, '2026-12-04', 9.2);

    expect($this->calibrator->usableDays($this->roof))->toHaveCount(12)
        ->and($this->calibrator->calibrate($this->roof))->toBeNull();
});

it('skips a window whose satellite sum is zero', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-20', 14, 0.0, 1.0);

    expect($this->calibrator->calibrate($this->roof))->toBeNull()
        ->and(DB::table('calibrations')->count())->toBe(0);
});

it('fails loudly when a calibration parameter has no value', function (): void {
    Parameter::query()->where('key', 'calibration_k_max')->update(['value' => null]);
    Cache::forget('voltis.parameters');
    app()->forgetInstance(Parameters::class);

    expect(fn () => app(RatioCalibrator::class)->calibrate($this->roof))->toThrow(MissingParameter::class);
});

it('recalibrates every roof from the nightly job', function (): void {
    MonitoringFixtures::calibrationDays($this->roof->id, '2026-11-20', 14, 10.0, 9.2);
    Roof::factory()->create();

    RecalibrateRoofs::dispatchSync();

    $calibration = Calibration::query()->sole();
    expect($calibration->roof_id)->toBe($this->roof->id)
        ->and($calibration->k)->toEqualWithDelta(0.92, 0.001)
        ->and(app(Calibrator::class))->toBeInstanceOf(RatioCalibrator::class);
});
