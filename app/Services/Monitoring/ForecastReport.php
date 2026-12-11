<?php

namespace App\Services\Monitoring;

use App\Models\Roof;
use App\Support\Sourced;
use App\Support\Sources;
use Carbon\CarbonImmutable;

/**
 * The hourly forecast of today and tomorrow (local) for a roof, in the shape of
 * resources/js/fixtures/forecast.json, corrected by the roof's calibration
 * factor when it has one. An incomplete day has no total.
 */
class ForecastReport
{
    public function __construct(private readonly SeriesReader $series) {}

    /**
     * @return array{
     *     refreshed_at: array{forecast: ?string, satellite: ?string},
     *     calibration_k: array{value: ?float, src: string},
     *     days: list<array{day: string, total_kwh: array{value: ?float, unit: string, src: string}, best_hours: array{start: string, end: string, kwh: float}|null, hours: list<array{start: string, kwh: ?float}>}>,
     *     sources: array<string, array{label: string, url: ?string, date: ?string, needs_source: bool}>
     * }
     */
    public function build(Roof $roof): array
    {
        $storedK = $roof->calibration?->k;
        $k = $storedK ?? 1.0;
        $today = LocalDay::today();
        $tomorrow = $today->addDay();
        $hoursByDay = $this->series->hours($roof->id, $today, $tomorrow);
        $days = [];

        foreach ([$today, $tomorrow] as $day) {
            $key = $day->format('Y-m-d');
            $days[] = $this->day($day, $hoursByDay[$key] ?? [], $k);
        }

        return [
            'refreshed_at' => [
                'forecast' => $roof->forecast_fetched_at?->toIso8601ZuluString(),
                'satellite' => $roof->satellite_fetched_at?->toIso8601ZuluString(),
            ],
            'calibration_k' => Sourced::of($storedK === null ? null : round($storedK, 3), 'voltis'),
            'days' => $days,
            'sources' => Sources::collect(['open-meteo-forecast', 'voltis']),
        ];
    }

    /**
     * @param  list<array{start: CarbonImmutable, kwh: ?float}>  $hours
     * @return array{day: string, total_kwh: array{value: ?float, unit: string, src: string}, best_hours: array{start: string, end: string, kwh: float}|null, hours: list<array{start: string, kwh: ?float}>}
     */
    private function day(CarbonImmutable $day, array $hours, float $k): array
    {
        $withKwh = array_filter($hours, fn (array $hour): bool => $hour['kwh'] !== null);
        $isComplete = count($withKwh) === LocalDay::hoursIn($day);
        $total = $isComplete ? round(array_sum(array_column($withKwh, 'kwh')) * $k, 2) : null;
        $best = BestHours::find($hours);

        return [
            'day' => $day->format('Y-m-d'),
            'total_kwh' => ['value' => $total, 'unit' => 'kWh', 'src' => 'open-meteo-forecast'],
            'best_hours' => $best === null ? null : [
                'start' => $best['start']->toIso8601ZuluString(),
                'end' => $best['end']->toIso8601ZuluString(),
                'kwh' => round($best['kwh'] * $k, 3),
            ],
            'hours' => array_map(fn (array $hour): array => [
                'start' => $hour['start']->toIso8601ZuluString(),
                'kwh' => $hour['kwh'] === null ? null : round($hour['kwh'] * $k, 3),
            ], $hours),
        ];
    }
}
