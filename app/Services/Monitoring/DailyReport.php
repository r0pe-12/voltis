<?php

namespace App\Services\Monitoring;

use App\Models\Roof;
use App\Support\Parameters;
use App\Support\Sourced;
use App\Support\Sources;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Expected (model, uncorrected), satellite-measured and actual production per
 * local day of a roof with the summary of its calibration, in the shape of
 * resources/js/fixtures/daily.json. A layer that is not complete for a past or
 * future day is null; today shows the energy measured so far, marked in progress.
 */
class DailyReport
{
    public function __construct(
        private readonly SeriesReader $series,
        private readonly RatioCalibrator $calibrator,
        private readonly Parameters $parameters,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function build(Roof $roof, CarbonImmutable $fromDay, CarbonImmutable $toDay): array
    {
        $settings = CalibrationSettings::fromParameters($this->parameters);
        $totals = $this->series->dailyTotals($roof->id, $fromDay, $toDay);
        $actual = $this->actual($roof, $fromDay, $toDay);
        $today = LocalDay::today()->format('Y-m-d');
        $days = [];

        for ($day = $fromDay; $day->lessThanOrEqualTo($toDay); $day = $day->addDay()) {
            $key = $day->format('Y-m-d');
            $days[] = $this->day($day, $totals[$key] ?? null, $actual[$key] ?? null, $key === $today);
        }

        $calibration = $roof->calibration;

        return [
            'from' => $fromDay->format('Y-m-d'),
            'to' => $toDay->format('Y-m-d'),
            'refreshed_at' => [
                'forecast' => $roof->forecast_fetched_at?->toIso8601ZuluString(),
                'satellite' => $roof->satellite_fetched_at?->toIso8601ZuluString(),
            ],
            'layers' => [
                'expected' => ['unit' => 'kWh', 'src' => 'open-meteo-forecast'],
                'measured' => ['unit' => 'kWh', 'src' => 'open-meteo-satellite'],
                'actual' => ['unit' => 'kWh', 'src' => 'user'],
            ],
            'days' => $days,
            'calibration' => [
                'k' => Sourced::of($calibration?->k === null ? null : round($calibration->k, 3), 'voltis'),
                'deviation_before_pct' => Sourced::of($this->percent($calibration?->deviation_before_pct), 'voltis', '%'),
                'deviation_after_pct' => Sourced::of($this->percent($calibration?->deviation_after_pct), 'voltis', '%'),
                'window_days' => $calibration?->window_days,
                'usable_days' => count($this->calibrator->usableDays($roof, $settings)),
                'min_days' => Sourced::of($settings->minDays, 'param:calibration_min_days', 'days'),
                'max_days' => Sourced::of($settings->maxDays, 'param:calibration_max_days', 'days'),
                'k_min' => Sourced::of($settings->kMin, 'param:calibration_k_min'),
                'k_max' => Sourced::of($settings->kMax, 'param:calibration_k_max'),
                'computed_at' => $calibration?->computed_at->toIso8601ZuluString(),
            ],
            'sources' => Sources::collect([
                'open-meteo-forecast', 'open-meteo-satellite', 'user', 'voltis',
                'param:calibration_min_days', 'param:calibration_max_days', 'param:calibration_k_min', 'param:calibration_k_max',
            ]),
        ];
    }

    /**
     * @param  array{expected: ?float, expected_hours: int, measured: ?float, measured_hours: int, measured_until: ?CarbonImmutable}|null  $total
     * @return array{day: string, expected_kwh: ?float, measured_kwh: ?float, actual_kwh: ?float, in_progress: bool, measured_until: ?string}
     */
    private function day(CarbonImmutable $day, ?array $total, ?float $actual, bool $isToday): array
    {
        $hours = LocalDay::hoursIn($day);
        $expected = $total !== null && $total['expected'] !== null && $total['expected_hours'] === $hours ? round($total['expected'], 2) : null;
        $measured = null;
        $measuredUntil = null;

        if ($total !== null && $total['measured'] !== null) {
            if ($isToday) {
                $measured = round($total['measured'], 2);
                $measuredUntil = $total['measured_until']?->toIso8601ZuluString();
            } elseif ($total['measured_hours'] === $hours) {
                $measured = round($total['measured'], 2);
            }
        }

        return [
            'day' => $day->format('Y-m-d'),
            'expected_kwh' => $expected,
            'measured_kwh' => $measured,
            'actual_kwh' => $actual === null ? null : round($actual, 3),
            'in_progress' => $isToday,
            'measured_until' => $measuredUntil,
        ];
    }

    /**
     * Actual production of the days in the range, keyed by day.
     *
     * @return array<string, float>
     */
    private function actual(Roof $roof, CarbonImmutable $fromDay, CarbonImmutable $toDay): array
    {
        return DB::table('actual_production')
            ->where('roof_id', $roof->id)
            ->whereBetween('day', [$fromDay->format('Y-m-d'), $toDay->format('Y-m-d')])
            ->selectRaw("to_char(day, 'YYYY-MM-DD') as day, kwh::double precision as kwh")
            ->pluck('kwh', 'day')
            ->map(fn (mixed $kwh): float => (float) $kwh)
            ->all();
    }

    private function percent(?float $value): ?float
    {
        return $value === null ? null : round($value, 1);
    }
}
