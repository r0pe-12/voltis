<?php

namespace Tests\Support;

use App\Models\HourlySeries;
use App\Models\Roof;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * The hourly series of the showcase roof 2090/144 as Voltis held them at
 * FETCHED_AT, from `monitoring` in docs/design/data/real-data.json, so that
 * resources/js/fixtures/forecast.json and daily.json are the real outcome of the
 * monitoring-api contract tests:
 *
 * - every local day of `monitoring.daily` before today (2026-11-20 … 2026-12-03)
 *   is complete in both layers: the whole expected and measured energy of the day
 *   in the hour that starts at 12:00 local, 0.0 in every other hour;
 * - the forecast of today and tomorrow is `monitoring.hourly_today_tomorrow`
 *   (`ts_local` is the end of the hour) plus tomorrow's night hour 23–24 h with
 *   0.0 kWh, which real-data.json does not list;
 * - today is measured up to the last hour that ended before FETCHED_AT
 *   (ts 2026-12-04T09:00:00Z): the energy measured so far in that hour, 0.0 before.
 *
 * `ts` is the end of the hour in UTC; local days follow config('voltis.timezone').
 */
final class ShowcaseSeries
{
    public const string FETCHED_AT = '2026-12-04T09:45:49Z';

    /**
     * Writes the hourly rows of the roof and marks both layers as fetched at FETCHED_AT.
     */
    public static function seed(Roof $roof): void
    {
        /** @var array{daily: list<array{day: string, expected_kwh: ?float, measured_kwh: ?float}>, hourly_today_tomorrow: list<array{ts_local: string, kwh: float, ghi: float, temp_c: float}>} $monitoring */
        $monitoring = File::json(base_path('docs/design/data/real-data.json'), JSON_THROW_ON_ERROR)['monitoring'];
        $timezone = (string) config('voltis.timezone');
        $fetchedAt = CarbonImmutable::parse(self::FETCHED_AT);
        $today = $fetchedAt->setTimezone($timezone)->startOfDay();

        /** @var array<string, array<string, float|null>> $hours columns of each hour, keyed by its end in UTC */
        $hours = [];

        foreach ($monitoring['daily'] as $day) {
            $dayStart = CarbonImmutable::parse($day['day'], $timezone);

            if ($dayStart->greaterThanOrEqualTo($today)) {
                continue;
            }

            foreach (self::hourStartsOf($dayStart) as $hourStart) {
                $isNoon = $hourStart->hour === 12;
                $hours[self::key($hourStart->addUTCHour())] = [
                    'kwh_expected' => self::share($day['expected_kwh'], $isNoon),
                    'kwh_measured' => self::share($day['measured_kwh'], $isNoon),
                ];
            }
        }

        foreach ($monitoring['hourly_today_tomorrow'] as $hour) {
            $key = self::key(CarbonImmutable::createFromFormat('Y-m-d H:i', $hour['ts_local'], $timezone));
            $hours[$key] = [
                ...$hours[$key] ?? [],
                'kwh_expected' => (float) $hour['kwh'],
                'ghi_f' => (float) $hour['ghi'],
                'temp_c' => (float) $hour['temp_c'],
            ];
        }

        $endOfTomorrow = self::key($today->addDays(2));
        $hours[$endOfTomorrow] = [...$hours[$endOfTomorrow] ?? [], 'kwh_expected' => 0.0];

        $measuredToday = collect($monitoring['daily'])->firstWhere('day', $today->toDateString())['measured_kwh'];
        $lastMeasuredEnd = $fetchedAt->startOfHour();

        foreach (self::hourStartsOf($today) as $hourStart) {
            $hourEnd = $hourStart->addUTCHour();

            if ($hourEnd->greaterThan($lastMeasuredEnd)) {
                break;
            }

            $key = self::key($hourEnd);
            $hours[$key] = [...$hours[$key] ?? [], 'kwh_measured' => self::share($measuredToday, $hourEnd->equalTo($lastMeasuredEnd))];
        }

        $rows = [];

        foreach ($hours as $ts => $columns) {
            $rows[] = [
                'roof_id' => $roof->id,
                'ts' => $ts,
                'ghi_f' => $columns['ghi_f'] ?? null,
                'temp_c' => $columns['temp_c'] ?? null,
                'kwh_expected' => $columns['kwh_expected'] ?? null,
                'kwh_measured' => $columns['kwh_measured'] ?? null,
                'updated_at' => self::key($fetchedAt),
            ];
        }

        DB::table('hourly_series')->upsert($rows, HourlySeries::KEY_COLUMNS, ['ghi_f', 'temp_c', 'kwh_expected', 'kwh_measured', 'updated_at']);

        $roof->update(['forecast_fetched_at' => $fetchedAt, 'satellite_fetched_at' => $fetchedAt]);
    }

    /**
     * The local start of every hour of a local day (23, 24 or 25 hours).
     *
     * @return list<CarbonImmutable>
     */
    private static function hourStartsOf(CarbonImmutable $dayStart): array
    {
        $hourStarts = [];
        $nextDay = $dayStart->addDay();

        for ($hourStart = $dayStart; $hourStart->lessThan($nextDay); $hourStart = $hourStart->addUTCHour()) {
            $hourStarts[] = $hourStart;
        }

        return $hourStarts;
    }

    /**
     * The energy of a layer in one hour: the whole day in the chosen hour, 0.0 in the
     * others, and no value in any hour when the day has none.
     */
    private static function share(?float $dayKwh, bool $holdsTheDay): ?float
    {
        if ($dayKwh === null) {
            return null;
        }

        return $holdsTheDay ? $dayKwh : 0.0;
    }

    /**
     * A moment as a UTC timestamp with offset, so the session time zone of the database never shifts it.
     */
    private static function key(CarbonImmutable $moment): string
    {
        return $moment->utc()->format('Y-m-d H:i:sP');
    }
}
