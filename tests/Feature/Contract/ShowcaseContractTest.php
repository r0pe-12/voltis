<?php

use App\Models\Assessment;
use App\Models\Roof;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Writes one hourly_series row per local hour of 28.11.–5.12. (ts = end of the hour in UTC): the
 * daily totals of real-data.json sit in the hour ending at 10:00 local time, every other hour is
 * 0.0; on 4.12. only the first 11 hours are measured, on 5.12. none.
 */
it('serves the showcase roof in the shape of showcase.json', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
    $this->seed(ParametersSeeder::class);
    $roof = Roof::factory()->showcase()->create([
        'forecast_fetched_at' => '2026-12-04T09:45:49Z',
        'satellite_fetched_at' => '2026-12-04T09:45:49Z',
    ]);
    Assessment::factory()->showcase()->create(['roof_id' => $roof->id]);

    $timezone = (string) config('voltis.timezone');
    $daily = collect(File::json(base_path('docs/design/data/real-data.json'), JSON_THROW_ON_ERROR)['monitoring']['daily'])->keyBy('day');
    $rows = [];

    foreach (['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'] as $day) {
        $dayStart = CarbonImmutable::parse($day, $timezone)->startOfDay()->utc();
        $dayEnd = CarbonImmutable::parse($day, $timezone)->addDay()->startOfDay()->utc();

        for ($hour = 0, $ts = $dayStart->addHour(); $ts <= $dayEnd; $hour++, $ts = $ts->addHour()) {
            $isTotalHour = $ts->setTimezone($timezone)->format('H:i') === '10:00';
            $isMeasured = match ($day) {
                '2026-12-04' => $hour < 11,
                '2026-12-05' => false,
                default => true,
            };

            $rows[] = [
                'roof_id' => $roof->id,
                'ts' => $ts->toIso8601String(),
                'kwh_expected' => $isTotalHour ? $daily[$day]['expected_kwh'] : 0.0,
                'kwh_measured' => $isMeasured ? ($isTotalHour ? $daily[$day]['measured_kwh'] : 0.0) : null,
                'updated_at' => now()->toIso8601String(),
            ];
        }
    }

    DB::table('hourly_series')->insert($rows);

    $response = $this->getJson(route('api.public.showcase'));

    $response->assertOk();
    expectMatchesContract($response, 'showcase.json');
})->skip('tok: landing');
