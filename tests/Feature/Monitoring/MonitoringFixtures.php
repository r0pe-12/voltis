<?php

namespace Tests\Feature\Monitoring;

use App\Models\ActualProduction;
use App\Models\HourlySeries;
use App\Services\Monitoring\LocalDay;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Hourly series and actual production shared by the tests of the monitoring-api
 * stream. `ts` is the end of the hour in UTC; days are local
 * (config('voltis.timezone')).
 */
final class MonitoringFixtures
{
    /**
     * docs/design/data/real-data.json, decoded.
     *
     * @return array<string, mixed>
     */
    public static function realData(): array
    {
        return File::json(base_path('docs/design/data/real-data.json'), JSON_THROW_ON_ERROR);
    }

    /**
     * Writes the given columns of one hour (upsert by roof and ts).
     *
     * @param  array<string, float|null>  $columns
     */
    public static function hour(int $roofId, string $tsUtc, array $columns): void
    {
        DB::table('hourly_series')->upsert(
            [['roof_id' => $roofId, 'ts' => self::key(CarbonImmutable::parse($tsUtc)), ...$columns, 'updated_at' => self::key(CarbonImmutable::now())]],
            HourlySeries::KEY_COLUMNS,
            [...array_keys($columns), 'updated_at'],
        );
    }

    /**
     * One row for every hour of a local day: each layer is 0.0 in every hour but the
     * one that starts at 12:00 local, which holds the whole value; a null layer is
     * null in every hour. With $measuredHours = N only the first N hours are
     * measured and the N-th holds the whole measured value.
     */
    public static function seedDay(int $roofId, string $day, ?float $expected, ?float $measured, ?int $measuredHours = null): void
    {
        $dayStart = LocalDay::parse($day);
        $hourCount = LocalDay::hoursIn($dayStart);
        $start = $dayStart->utc();
        $rows = [];

        for ($index = 0; $index < $hourCount; $index++) {
            $hourStart = $start->addHours($index);
            $isNoon = $hourStart->setTimezone(LocalDay::timezone())->hour === 12;
            $measuredValue = null;

            if ($measured !== null) {
                if ($measuredHours === null) {
                    $measuredValue = $isNoon ? $measured : 0.0;
                } elseif ($index < $measuredHours) {
                    $measuredValue = $index === $measuredHours - 1 ? $measured : 0.0;
                }
            }

            $rows[] = [
                'roof_id' => $roofId,
                'ts' => self::key($hourStart->addHour()),
                'kwh_expected' => $expected === null ? null : ($isNoon ? $expected : 0.0),
                'kwh_measured' => $measuredValue,
                'updated_at' => self::key(CarbonImmutable::now()),
            ];
        }

        DB::table('hourly_series')->upsert($rows, HourlySeries::KEY_COLUMNS, ['kwh_expected', 'kwh_measured', 'updated_at']);
    }

    /**
     * The 48 hours of monitoring.hourly_today_tomorrow (`ts_local` is the end of
     * the hour) plus the night hour ending 2026-12-05T23:00:00Z with 0.0 kWh.
     */
    public static function seedRealForecast(int $roofId): void
    {
        /** @var list<array{ts_local: string, kwh: float, ghi: float, temp_c: float}> $hours */
        $hours = self::realData()['monitoring']['hourly_today_tomorrow'];

        foreach ($hours as $hour) {
            $ts = CarbonImmutable::createFromFormat('Y-m-d H:i', $hour['ts_local'], LocalDay::timezone());
            self::hour($roofId, $ts->utc()->toIso8601String(), [
                'kwh_expected' => (float) $hour['kwh'],
                'ghi_f' => (float) $hour['ghi'],
                'temp_c' => (float) $hour['temp_c'],
            ]);
        }

        self::hour($roofId, '2026-12-05T23:00:00Z', ['kwh_expected' => 0.0]);
    }

    /**
     * Complete days 2026-11-20 … 2026-12-03 of monitoring.daily, the real forecast,
     * and today measured up to the hour ending 2026-12-04T09:00:00Z (1.69 kWh).
     */
    public static function seedRealDaily(int $roofId): void
    {
        /** @var list<array{day: string, expected_kwh: ?float, measured_kwh: ?float}> $days */
        $days = self::realData()['monitoring']['daily'];

        foreach ($days as $day) {
            if ($day['day'] >= '2026-11-20' && $day['day'] <= '2026-12-03') {
                self::seedDay($roofId, $day['day'], $day['expected_kwh'], $day['measured_kwh']);
            }
        }

        self::seedRealForecast($roofId);

        for ($hour = 0; $hour <= 9; $hour++) {
            self::hour($roofId, sprintf('2026-12-04T%02d:00:00Z', $hour), ['kwh_measured' => $hour === 9 ? 1.69 : 0.0]);
        }
    }

    /**
     * The actual production of one day.
     */
    public static function actual(int $roofId, string $day, float $kwh, string $source = 'manual'): void
    {
        DB::table('actual_production')->upsert(
            [['roof_id' => $roofId, 'day' => $day, 'kwh' => $kwh, 'source' => $source, 'created_at' => self::key(CarbonImmutable::now())]],
            ActualProduction::KEY_COLUMNS,
            ['kwh', 'source'],
        );
    }

    /**
     * $count consecutive complete days from $firstDay, each with $measured kWh in
     * both layers and $actual kWh of actual production.
     */
    public static function calibrationDays(int $roofId, string $firstDay, int $count, float $measured, float $actual): void
    {
        $day = LocalDay::parse($firstDay);

        for ($index = 0; $index < $count; $index++) {
            self::seedDay($roofId, $day->format('Y-m-d'), $measured, $measured);
            self::actual($roofId, $day->format('Y-m-d'), $actual);
            $day = $day->addDay();
        }
    }

    /**
     * A moment as a UTC timestamp with offset.
     */
    private static function key(CarbonImmutable $moment): string
    {
        return $moment->utc()->format('Y-m-d H:i:sP');
    }
}
