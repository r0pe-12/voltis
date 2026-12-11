<?php

namespace App\Services\Monitoring;

use App\Contracts\Calibrator;
use App\Models\Calibration;
use App\Models\Roof;
use App\Support\Parameters;
use Illuminate\Support\Facades\DB;

/**
 * The calibration factor k = ΣE_a / ΣE_s of a roof (SPEC §6.5): actual against
 * satellite-measured production over the usable days of the last
 * calibration_max_days calendar days before today. A usable day has actual
 * production and a completely measured satellite layer. Too few usable days or
 * no measured energy leave the roof without a factor (its row is deleted).
 */
class RatioCalibrator implements Calibrator
{
    public function __construct(
        private readonly Parameters $parameters,
        private readonly SeriesReader $series,
    ) {}

    public function calibrate(Roof $roof): ?Calibration
    {
        $settings = CalibrationSettings::fromParameters($this->parameters);
        $days = $this->usableDays($roof, $settings);
        $measuredSum = array_sum(array_column($days, 'measured'));
        $actualSum = array_sum(array_column($days, 'actual'));

        if (count($days) < $settings->minDays || $measuredSum <= 0.0) {
            $roof->calibration()->delete();

            return null;
        }

        $k = round(min(max($actualSum / $measuredSum, $settings->kMin), $settings->kMax), 3);

        return $roof->calibration()->updateOrCreate([], [
            'k' => $k,
            'window_days' => count($days),
            'deviation_before_pct' => $this->deviation($days, 1.0, $actualSum),
            'deviation_after_pct' => $this->deviation($days, $k, $actualSum),
            'computed_at' => now(),
        ]);
    }

    /**
     * The usable days of the window [today − maxDays, today − 1], in ascending order.
     *
     * @return list<array{day: string, measured: float, actual: float}>
     */
    public function usableDays(Roof $roof, ?CalibrationSettings $settings = null): array
    {
        $settings ??= CalibrationSettings::fromParameters($this->parameters);
        $today = LocalDay::today();
        $firstDay = $today->subDays($settings->maxDays);
        $lastDay = $today->subDay();

        /** @var array<string, float> $actual */
        $actual = DB::table('actual_production')
            ->where('roof_id', $roof->id)
            ->where('day', '>=', $firstDay->format('Y-m-d'))
            ->where('day', '<', $today->format('Y-m-d'))
            ->orderBy('day')
            ->selectRaw("to_char(day, 'YYYY-MM-DD') as day, kwh::double precision as kwh")
            ->pluck('kwh', 'day')
            ->map(fn (mixed $kwh): float => (float) $kwh)
            ->all();

        $totals = $this->series->dailyTotals($roof->id, $firstDay, $lastDay);
        $days = [];

        foreach ($actual as $day => $kwh) {
            $total = $totals[$day] ?? null;

            if ($total === null || $total['measured'] === null || $total['measured_hours'] !== LocalDay::hoursIn(LocalDay::parse($day))) {
                continue;
            }

            $days[] = ['day' => $day, 'measured' => $total['measured'], 'actual' => $kwh];
        }

        return $days;
    }

    /**
     * Σ|k·E_s − E_a| / ΣE_a × 100 over the usable days (NFR-4); no actual energy → null.
     *
     * @param  list<array{day: string, measured: float, actual: float}>  $days
     */
    private function deviation(array $days, float $k, float $actualSum): ?float
    {
        if ($actualSum <= 0.0) {
            return null;
        }

        $error = 0.0;

        foreach ($days as $day) {
            $error += abs($k * $day['measured'] - $day['actual']);
        }

        return round($error / $actualSum * 100, 1);
    }
}
