<?php

namespace App\Services\Monitoring;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Reads hourly_series of a roof by local day. The day of an hour is the local
 * day of its middle (`ts − 30 min`), grouped in SQL with an explicit timezone so
 * the session timezone of the database never shifts an hour into another day.
 */
class SeriesReader
{
    private const string DAY_SQL = "to_char((ts - interval '30 minutes') at time zone ?, 'YYYY-MM-DD')";

    /**
     * The sums of both layers per local day; only days with rows are listed.
     *
     * @return array<string, array{expected: ?float, expected_hours: int, measured: ?float, measured_hours: int, measured_until: ?CarbonImmutable}>
     */
    public function dailyTotals(int $roofId, CarbonImmutable $fromDay, CarbonImmutable $toDay): array
    {
        [$from, $to] = LocalDay::tsRange($fromDay, $toDay);

        $rows = DB::table('hourly_series')
            ->selectRaw(self::DAY_SQL.' as day', [LocalDay::timezone()])
            ->selectRaw('sum(kwh_expected)::double precision as expected')
            ->selectRaw('count(kwh_expected) as expected_hours')
            ->selectRaw('sum(kwh_measured)::double precision as measured')
            ->selectRaw('count(kwh_measured) as measured_hours')
            ->selectRaw("to_char(max(ts) filter (where kwh_measured is not null) at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as measured_until")
            ->where('roof_id', $roofId)
            ->where('ts', '>', $from)
            ->where('ts', '<=', $to)
            ->groupByRaw('1')
            ->orderByRaw('1')
            ->get();

        $totals = [];

        foreach ($rows as $row) {
            $totals[(string) $row->day] = [
                'expected' => $row->expected === null ? null : (float) $row->expected,
                'expected_hours' => (int) $row->expected_hours,
                'measured' => $row->measured === null ? null : (float) $row->measured,
                'measured_hours' => (int) $row->measured_hours,
                'measured_until' => $row->measured_until === null ? null : CarbonImmutable::parse((string) $row->measured_until),
            ];
        }

        return $totals;
    }

    /**
     * The hours of each local day in order, described by their start in UTC, with the expected kWh.
     *
     * @return array<string, list<array{start: CarbonImmutable, kwh: ?float}>>
     */
    public function hours(int $roofId, CarbonImmutable $fromDay, CarbonImmutable $toDay): array
    {
        [$from, $to] = LocalDay::tsRange($fromDay, $toDay);

        $rows = DB::table('hourly_series')
            ->selectRaw(self::DAY_SQL.' as day', [LocalDay::timezone()])
            ->selectRaw("to_char(ts at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as ts_utc")
            ->selectRaw('kwh_expected::double precision as kwh')
            ->where('roof_id', $roofId)
            ->where('ts', '>', $from)
            ->where('ts', '<=', $to)
            ->orderBy('ts')
            ->get();

        $hours = [];

        foreach ($rows as $row) {
            $hours[(string) $row->day][] = [
                'start' => CarbonImmutable::parse((string) $row->ts_utc)->subHour(),
                'kwh' => $row->kwh === null ? null : (float) $row->kwh,
            ];
        }

        return $hours;
    }
}
