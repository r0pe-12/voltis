<?php

namespace App\Http\Controllers\Api\Landing;

use App\Models\Assessment;
use App\Models\Roof;
use App\Support\Parameters;
use App\Support\Sourced;
use App\Support\Sources;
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
 *
 * Roof sides and facts are rows of `parameters`; a row without a confirmed value gives
 * null and its source says `needs_source`. A missing row is an error of the seed and is
 * not caught here. Yearly production and CO₂ are what the latest stored assessment of
 * the roof says: nothing is calculated again.
 *
 * @phpstan-type SourcedValue array{value: mixed, unit?: string, src: string}
 * @phpstan-type ShowcaseDay array{day: string, expected_kwh: float|null, measured_kwh: float|null, measured_partial: bool, actual_kwh: float|null}
 * @phpstan-type SourceInfo array{label: string, url: string|null, date: string|null, needs_source: bool}
 */
class ShowcaseData
{
    /**
     * Roof sides in the order of the response; the yield of a side is the parameter
     * `orientation_yield_{side}_30`.
     */
    private const array SIDES = ['south', 'southeast', 'east', 'north'];

    /**
     * Fact of the response => key of its parameter.
     */
    private const array FACT_PARAMETERS = [
        'system_loss' => 'system_loss',
        'panel_wp_per_m2' => 'panel_wp_per_m2',
        'emission_factor' => 'emission_factor_ifi',
        'neighbor_radius' => 'neighbor_radius',
        'simplified_max_kw' => 'simplified_max_kw',
        'cedis_decision_days' => 'cedis_decision_days',
    ];

    private const string YEARLY_PRODUCTION_SOURCE = 'pvgis';

    private const string CO2_SOURCE = 'param:emission_factor_ifi';

    /**
     * Sources the landing page names in its text, whatever the numbers of the response cite.
     */
    private const array SOURCES_OF_THE_STORY = [
        'pvgis', 'overture', 'open-meteo-forecast', 'open-meteo-satellite', 'user', 'law:oie', 'law:153-dev',
    ];

    /**
     * Local days before today in the response; with today and tomorrow that is 8 days.
     */
    private const int DAYS_BEFORE_TODAY = 6;

    private const string TIME_FORMAT = 'Y-m-d\TH:i:s\Z';

    /**
     * With the offset, so the session time zone of the database never shifts a bound moment.
     */
    private const string BINDING_FORMAT = 'Y-m-d H:i:sP';

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * @return array{
     *     roof: array{label: string|null, system_kw: SourcedValue},
     *     refreshed: array{forecast: string|null, satellite: string|null},
     *     days: list<ShowcaseDay>,
     *     orientation: list<array{side: string, yield: SourcedValue}>,
     *     yearly: array{kwh_year: SourcedValue, co2_kg_year: SourcedValue, fetched_at: string|null},
     *     facts: array<string, SourcedValue>,
     *     sources: array<string, SourceInfo>,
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

        $showcase = [
            'roof' => [
                'label' => $roof->label,
                'system_kw' => Sourced::of((float) $roof->kwp, $this->systemSizeSource($assessment), 'kW'),
            ],
            'refreshed' => [
                'forecast' => $this->utc($roof->forecast_fetched_at),
                'satellite' => $this->utc($roof->satellite_fetched_at),
            ],
            'days' => $this->days($roof, $now),
            'orientation' => $this->orientation(),
            'yearly' => $this->yearly($assessment),
            'facts' => $this->facts(),
        ];

        return [...$showcase, 'sources' => $this->sources($showcase)];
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

    /**
     * The yearly yield of each roof side, in the order of `SIDES`.
     *
     * @return list<array{side: string, yield: SourcedValue}>
     */
    private function orientation(): array
    {
        return array_map(fn (string $side): array => [
            'side' => $side,
            'yield' => $this->parameter("orientation_yield_{$side}_30"),
        ], self::SIDES);
    }

    /**
     * What the latest assessment of the roof stored; null values while there is none.
     * CO₂ is read as stored (`economics.co2_kg_year.value`), never calculated here.
     *
     * @return array{kwh_year: SourcedValue, co2_kg_year: SourcedValue, fetched_at: string|null}
     */
    private function yearly(?Assessment $assessment): array
    {
        return [
            'kwh_year' => Sourced::of($this->number($assessment?->kwh_year), self::YEARLY_PRODUCTION_SOURCE, 'kWh'),
            'co2_kg_year' => Sourced::of($this->number(data_get($assessment?->economics, 'co2_kg_year.value')), self::CO2_SOURCE, 'kg'),
            'fetched_at' => $this->utc($assessment?->fetched_at),
        ];
    }

    /**
     * @return array<string, SourcedValue>
     */
    private function facts(): array
    {
        return array_map($this->parameter(...), self::FACT_PARAMETERS);
    }

    /**
     * The value of a parameter today, with the unit of its row.
     *
     * @return SourcedValue
     */
    private function parameter(string $key): array
    {
        $parameter = $this->parameters->get($key);

        return Sourced::of($parameter->value, "param:{$key}", $parameter->unit);
    }

    /**
     * The source of every `src` in the response and of what the story names, sorted by key.
     *
     * @param  array<string, mixed>  $showcase
     * @return array<string, SourceInfo>
     */
    private function sources(array $showcase): array
    {
        $keys = [...self::SOURCES_OF_THE_STORY, ...$this->sourceKeys($showcase)];
        $keys = array_values(array_unique($keys));
        sort($keys, SORT_STRING);

        return Sources::collect($keys);
    }

    /**
     * Every `src` of a sourced value anywhere in the given part of the response.
     *
     * @param  array<array-key, mixed>  $part
     * @return list<string>
     */
    private function sourceKeys(array $part): array
    {
        $keys = [];

        foreach ($part as $key => $value) {
            if ($key === 'src' && is_string($value)) {
                $keys[] = $value;
            } elseif (is_array($value)) {
                array_push($keys, ...$this->sourceKeys($value));
            }
        }

        return $keys;
    }

    private function number(mixed $value): ?float
    {
        return is_numeric($value) ? (float) $value : null;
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
