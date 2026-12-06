<?php

namespace App\Http\Controllers\Api\Landing;

use App\Models\Assessment;
use App\Models\Roof;
use App\Support\Sourced;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * What the landing page shows of the showcase roof (`roofs.is_showcase`), in the shape
 * of `ShowcaseResponse`: read from the database only, never from the services of other
 * streams.
 *
 * Daily energy follows the rules of the monitoring `/daily` report, so the landing page
 * and Moj krov show the same numbers:
 *
 * - `hourly_series.ts` is the end of an hour, so the hour belongs to the local day
 *   (config `voltis.timezone`) of its midpoint, `ts − 30 min`;
 * - a layer (expected, measured) is complete on a day when it has a value in every
 *   hour of that local day (23, 24 or 25 hours); an incomplete layer is null, never a
 *   partial sum shown as a whole day;
 * - the only exception is what is measured today: the sum so far, flagged with
 *   `measured_partial`.
 */
class ShowcaseData
{
    /**
     * Local days before today in the response; with today and tomorrow that is 8 days.
     */
    private const int DAYS_BEFORE_TODAY = 6;

    private const string TIME_FORMAT = 'Y-m-d\TH:i:s\Z';

    /**
     * With the offset, so the session time zone of the database never shifts a bound moment.
     */
    private const string BINDING_FORMAT = 'Y-m-d H:i:sP';

    /**
     * @return array{
     *     roof: array{label: string|null, system_kw: array{value: mixed, unit?: string, src: string}},
     *     refreshed: array{forecast: string|null, satellite: string|null},
     *     days: list<array{day: string, expected_kwh: float|null, measured_kwh: float|null, measured_partial: bool, actual_kwh: float|null}>,
     * }|null null when no roof is the showcase roof
     */
    public function build(CarbonImmutable $now): ?array
    {
        $roof = Roof::query()
            ->where('is_showcase', true)
            ->first(['id', 'label', 'kwp', 'forecast_fetched_at', 'satellite_fetched_at']);

        if ($roof === null) {
            return null;
        }

        $assessment = $this->latestAssessment($roof);

        return [
            'roof' => [
                'label' => $roof->label,
                'system_kw' => Sourced::of((float) $roof->kwp, $this->systemSizeSource($assessment), 'kW'),
            ],
            'refreshed' => [
                'forecast' => $this->utc($roof->forecast_fetched_at),
                'satellite' => $this->utc($roof->satellite_fetched_at),
            ],
            'days' => $this->days($roof, $now),
        ];
    }

    private function latestAssessment(Roof $roof): ?Assessment
    {
        return $roof->assessments()->latest('fetched_at')->first();
    }

    /**
     * The same rule as `kwp` of a roof on Moj krov: the owner's own size is `user`, a
     * size the rules chose is `rules`, and a roof nobody assessed yet is `voltis`.
     */
    private function systemSizeSource(?Assessment $assessment): string
    {
        return match (true) {
            $assessment === null => 'voltis',
            data_get($assessment->inputs, 'overrides.kwp') !== null => 'user',
            default => 'rules',
        };
    }

    /**
     * The last seven local days (today included) and tomorrow.
     *
     * @return list<array{day: string, expected_kwh: float|null, measured_kwh: float|null, measured_partial: bool, actual_kwh: float|null}>
     */
    private function days(Roof $roof, CarbonImmutable $now): array
    {
        $timezone = (string) config('voltis.timezone');
        $today = $now->setTimezone($timezone)->startOfDay();
        $firstDay = $today->subDays(self::DAYS_BEFORE_TODAY);
        $tomorrow = $today->addDay();

        // Hours end in (start of the first day, end of tomorrow]; the alias groups them,
        // because a repeated placeholder would be a different expression for Postgres.
        $hours = DB::table('hourly_series')
            ->where('roof_id', $roof->id)
            ->where('ts', '>', $firstDay->utc()->format(self::BINDING_FORMAT))
            ->where('ts', '<=', $tomorrow->addDay()->utc()->format(self::BINDING_FORMAT))
            ->selectRaw("((ts - interval '30 minutes') at time zone ?)::date as local_day", [$timezone])
            ->selectRaw('sum(kwh_expected::double precision) as expected_kwh, count(kwh_expected) as expected_hours')
            ->selectRaw('sum(kwh_measured::double precision) as measured_kwh, count(kwh_measured) as measured_hours')
            ->groupBy('local_day')
            ->get()
            ->keyBy('local_day');

        $actual = DB::table('actual_production')
            ->where('roof_id', $roof->id)
            ->whereBetween('day', [$firstDay->toDateString(), $tomorrow->toDateString()])
            ->pluck('kwh', 'day');

        $days = [];

        for ($day = $firstDay; $day->lessThanOrEqualTo($tomorrow); $day = $day->addDay()) {
            $key = $day->toDateString();
            $isToday = $day->equalTo($today);
            $hoursOfDay = intdiv($day->addDay()->getTimestamp() - $day->getTimestamp(), 3600);
            $sums = $hours->get($key);

            $expectedHours = (int) ($sums->expected_hours ?? 0);
            $measuredHours = (int) ($sums->measured_hours ?? 0);
            $measuredCounts = $isToday ? $measuredHours > 0 : $measuredHours === $hoursOfDay;
            $measured = $measuredCounts ? $this->kwh($sums->measured_kwh ?? null) : null;

            $days[] = [
                'day' => $key,
                'expected_kwh' => $expectedHours === $hoursOfDay ? $this->kwh($sums->expected_kwh ?? null) : null,
                'measured_kwh' => $measured,
                'measured_partial' => $isToday && $measured !== null,
                'actual_kwh' => $this->kwh($actual->get($key)),
            ];
        }

        return $days;
    }

    private function kwh(mixed $value): ?float
    {
        return is_numeric($value) ? round((float) $value, 2) : null;
    }

    private function utc(?CarbonImmutable $moment): ?string
    {
        return $moment?->utc()->format(self::TIME_FORMAT);
    }
}
