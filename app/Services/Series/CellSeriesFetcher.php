<?php

namespace App\Services\Series;

use App\Contracts\Data\FetchReport;
use App\Contracts\Data\RadiationHour;
use App\Contracts\Data\SimulateRequest;
use App\Contracts\Data\WeatherHour;
use App\Contracts\OpenMeteoClient;
use App\Contracts\PvEngineClient;
use App\Contracts\SeriesFetcher;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Services\Sources\PvEngine\PvEngineWire;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

/**
 * The hourly fetch of the tracked roofs (design spec §6.4, §10). The roofs are
 * grouped by grid cell; the forecast of all cells comes from one Open-Meteo
 * call and the satellite radiation of the last 24 hours from one call per
 * cell. Each layer is computed by one pv-engine `/simulate` call and written
 * by HourlySeriesWriter.
 *
 * A failed source or pv-engine hits only its layer and its cells: the weather
 * that did arrive is still written, the stored kWh stays, and the fetch moment
 * of a layer moves only for the roofs pv-engine returned hours for. Every
 * caught SourceUnavailable is logged as `series.layer_failed`, every run as
 * `series.fetch`. A MissingParameter is not caught: the job fails.
 *
 * @phpstan-type Layer 'forecast'|'satellite'
 * @phpstan-type Engine array{gamma_pdc: float, loss: float, model: array{albedo: float, faiman_u0: float, faiman_u1: float}}
 * @phpstan-type LayerResult array{written: int, failed: array<string, true>}
 */
class CellSeriesFetcher implements SeriesFetcher
{
    private const string FORECAST = 'forecast';

    private const string SATELLITE = 'satellite';

    public function __construct(
        private readonly OpenMeteoClient $openMeteo,
        private readonly PvEngineClient $pvEngine,
        private readonly TrackedRoofRepository $trackedRoofs,
        private readonly HourlySeriesWriter $writer,
        private readonly Parameters $parameters,
    ) {}

    /**
     * The hourly run: the forecast of yesterday, today and tomorrow and the
     * satellite radiation of the last 24 hours, for every tracked roof.
     *
     * @throws MissingParameter when a parameter of pv-engine has no value
     */
    public function run(): FetchReport
    {
        $now = CarbonImmutable::now('UTC');
        $to = $now->startOfHour();

        return $this->fetch(
            $this->trackedRoofs->tracked(),
            fn (array $cells): array => $this->openMeteo->forecast($cells),
            $to->subDay(),
            $to,
            $now,
        );
    }

    /**
     * The same layers as run(), reaching $days back: the forecast from then to
     * the end of tomorrow (UTC) and the satellite radiation from then to now,
     * for every tracked roof or only the given one. Expected hours already
     * stored stay as they are (HourlySeriesWriter); the source calls are the
     * same as in one hourly run, one forecast call and one satellite call per
     * cell, each over the longer window.
     *
     * @throws MissingParameter when a parameter of pv-engine has no value
     */
    public function backfill(int $days, ?int $roofId = null): FetchReport
    {
        $now = CarbonImmutable::now('UTC');
        $to = $now->startOfHour();
        $from = $to->subDays($days);
        $forecastTo = $now->startOfDay()->addDays(2);

        $roofs = $this->trackedRoofs->tracked();

        if ($roofId !== null) {
            $roofs = $roofs->filter(fn (TrackedRoof $roof): bool => $roof->id === $roofId)->values();
        }

        return $this->fetch(
            $roofs,
            fn (array $cells): array => $this->openMeteo->forecastBetween($cells, $from, $forecastTo),
            $from,
            $to,
            $now,
        );
    }

    /**
     * Both layers for the roofs: the forecast as $forecastOf fetches it and
     * the satellite radiation for `$from < ts ≤ $to`.
     *
     * @param  Collection<int, TrackedRoof>  $roofs
     * @param  Closure(list<string>): array<string, list<WeatherHour>>  $forecastOf
     *
     * @throws MissingParameter when a parameter of pv-engine has no value
     */
    private function fetch(Collection $roofs, Closure $forecastOf, CarbonImmutable $from, CarbonImmutable $to, CarbonImmutable $now): FetchReport
    {
        $roofsByCell = $this->byCell($roofs);

        if ($roofsByCell === []) {
            return $this->report(0, 0, 0, []);
        }

        $engine = [
            'gamma_pdc' => PvEngineWire::parameter($this->parameters, 'gamma_pdc'),
            'loss' => PvEngineWire::parameter($this->parameters, 'system_loss'),
            'model' => PvEngineWire::model($this->parameters),
        ];

        $forecast = $this->forecast($roofsByCell, $forecastOf, $engine, $now);
        $satellite = $this->satellite($roofsByCell, $engine, $from, $to, $now);

        return $this->report(
            count($roofsByCell),
            $roofs->count(),
            $forecast['written'] + $satellite['written'],
            $this->failedCells(array_keys($roofsByCell), $forecast['failed'], $satellite['failed']),
        );
    }

    /**
     * The forecast layer: one Open-Meteo call for all cells ($forecastOf),
     * one pv-engine call for the cells that got hours. A cell fails when Open-Meteo fails,
     * when it got no hour, or when pv-engine fails.
     *
     * @param  array<string, non-empty-list<TrackedRoof>>  $roofsByCell
     * @param  Closure(list<string>): array<string, list<WeatherHour>>  $forecastOf
     * @param  Engine  $engine
     * @return LayerResult
     */
    private function forecast(array $roofsByCell, Closure $forecastOf, array $engine, CarbonImmutable $now): array
    {
        $cells = array_keys($roofsByCell);

        try {
            $forecast = $forecastOf($cells);
        } catch (SourceUnavailable $e) {
            $this->layerFailed(self::FORECAST, $cells, $e);

            return ['written' => 0, 'failed' => array_fill_keys($cells, true)];
        }

        $failed = [];
        $hoursByCell = [];

        foreach ($cells as $cell) {
            $hours = $forecast[$cell] ?? [];

            if ($hours === []) {
                $failed[$cell] = true;
            } else {
                $hoursByCell[$cell] = $hours;
            }
        }

        if ($hoursByCell === []) {
            return ['written' => 0, 'failed' => $failed];
        }

        $roofs = $this->roofsOf($roofsByCell, array_keys($hoursByCell));
        $kwhByRoof = $this->simulate(self::FORECAST, $roofs, $hoursByCell, $engine);

        if ($kwhByRoof === null) {
            $failed += array_fill_keys(array_keys($hoursByCell), true);
        }

        $written = $this->writer->writeForecast(collect($roofs), $hoursByCell, $kwhByRoof, $now);
        $this->writer->touch(array_keys($kwhByRoof ?? []), 'forecast_fetched_at', $now);

        return ['written' => $written, 'failed' => $failed];
    }

    /**
     * The satellite layer: one Open-Meteo call per cell for `$from < ts ≤ $to`,
     * with the temperature and wind stored by the forecast (of this run, or of
     * an earlier one when this forecast failed). An hour without a stored
     * temperature is neither sent nor written. A cell fails when its satellite
     * call fails or returns no hour, when none of its hours has a stored
     * temperature, or when pv-engine fails.
     *
     * @param  array<string, non-empty-list<TrackedRoof>>  $roofsByCell
     * @param  Engine  $engine
     * @return LayerResult
     */
    private function satellite(array $roofsByCell, array $engine, CarbonImmutable $from, CarbonImmutable $to, CarbonImmutable $now): array
    {
        $failed = [];
        $radiationByCell = [];

        foreach (array_keys($roofsByCell) as $cell) {
            try {
                $hours = $this->openMeteo->satellite($cell, $from, $to);
            } catch (SourceUnavailable $e) {
                $this->layerFailed(self::SATELLITE, [$cell], $e);
                $failed[$cell] = true;

                continue;
            }

            if ($hours === []) {
                $failed[$cell] = true;
            } else {
                $radiationByCell[$cell] = $hours;
            }
        }

        if ($radiationByCell === []) {
            return ['written' => 0, 'failed' => $failed];
        }

        $stored = $this->writer->storedWeather(
            array_map(
                fn (array $roofs): array => array_map(fn (TrackedRoof $roof): int => $roof->id, $roofs),
                array_intersect_key($roofsByCell, $radiationByCell),
            ),
            $from,
            $to,
        );

        /** @var array<string, list<RadiationHour>> $hoursByCell */
        $hoursByCell = [];
        /** @var array<string, list<WeatherHour>> $weatherByCell */
        $weatherByCell = [];

        foreach ($radiationByCell as $cell => $hours) {
            foreach ($hours as $hour) {
                $weather = $stored[$cell][PvEngineWire::timestamp($hour->ts)] ?? null;

                if ($weather === null) {
                    continue;
                }

                $hoursByCell[$cell][] = $hour;
                $weatherByCell[$cell][] = new WeatherHour($hour->ts, $hour->ghi, $hour->dni, $hour->dhi, $weather['temp'], $weather['wind']);
            }

            if (! isset($hoursByCell[$cell])) {
                $failed[$cell] = true;
            }
        }

        if ($weatherByCell === []) {
            return ['written' => 0, 'failed' => $failed];
        }

        $roofs = $this->roofsOf($roofsByCell, array_keys($weatherByCell));
        $kwhByRoof = $this->simulate(self::SATELLITE, $roofs, $weatherByCell, $engine);

        if ($kwhByRoof === null) {
            $failed += array_fill_keys(array_keys($weatherByCell), true);
        }

        $written = $this->writer->writeSatellite(collect($roofs), $hoursByCell, $kwhByRoof, $now);
        $this->writer->touch(array_keys($kwhByRoof ?? []), 'satellite_fetched_at', $now);

        return ['written' => $written, 'failed' => $failed];
    }

    /**
     * The kWh pv-engine computes for the roofs over the weather of their
     * cells, or null when pv-engine is unavailable (logged).
     *
     * @param  Layer  $layer
     * @param  list<TrackedRoof>  $roofs
     * @param  array<string, list<WeatherHour>>  $weatherByCell
     * @param  Engine  $engine
     * @return array<int, array<string, float>>|null roof id ⇒ hour key ⇒ kWh, only the roofs pv-engine returned at least one hour for
     */
    private function simulate(string $layer, array $roofs, array $weatherByCell, array $engine): ?array
    {
        $request = new SimulateRequest(
            array_map(fn (TrackedRoof $roof): array => $roof->toEngineRoof($engine['gamma_pdc'], $engine['loss']), $roofs),
            array_map(PvEngineWire::weatherHours(...), $weatherByCell),
            $engine['model'],
        );

        try {
            $energy = $this->pvEngine->simulate($request);
        } catch (SourceUnavailable $e) {
            $this->layerFailed($layer, array_keys($weatherByCell), $e);

            return null;
        }

        return $this->kwhByRoof($roofs, $energy);
    }

    /**
     * The kWh of each requested roof by hour key; a roof pv-engine returned no
     * hour for, and a roof id that was not requested, are left out.
     *
     * @param  list<TrackedRoof>  $roofs
     * @param  array<array-key, list<array{ts: CarbonImmutable, kwh: float}>>  $energy  roof id ⇒ its hours, as PvEngineClient::simulate() returns it: PHP stores a numeric roof id key as an int
     * @return array<int, array<string, float>> roof id ⇒ hour key ⇒ kWh
     */
    private function kwhByRoof(array $roofs, array $energy): array
    {
        $kwhByRoof = [];

        foreach ($roofs as $roof) {
            foreach ($energy[$roof->id] ?? [] as $hour) {
                $kwhByRoof[$roof->id][PvEngineWire::timestamp($hour['ts'])] = $hour['kwh'];
            }
        }

        return $kwhByRoof;
    }

    /**
     * The roofs grouped by grid cell, cells in the order of their first roof.
     *
     * @param  Collection<int, TrackedRoof>  $roofs
     * @return array<string, non-empty-list<TrackedRoof>>
     */
    private function byCell(Collection $roofs): array
    {
        $byCell = [];

        foreach ($roofs as $roof) {
            $byCell[$roof->cell][] = $roof;
        }

        return $byCell;
    }

    /**
     * The roofs of the given cells, cell by cell.
     *
     * @param  array<string, non-empty-list<TrackedRoof>>  $roofsByCell
     * @param  list<string>  $cells
     * @return list<TrackedRoof>
     */
    private function roofsOf(array $roofsByCell, array $cells): array
    {
        return array_merge(...array_map(fn (string $cell): array => $roofsByCell[$cell], $cells));
    }

    /**
     * The failed layers of every cell that has one, cells in the order of
     * their first roof.
     *
     * @param  list<string>  $cells
     * @param  array<string, true>  $forecastFailed
     * @param  array<string, true>  $satelliteFailed
     * @return array<string, list<Layer>>
     */
    private function failedCells(array $cells, array $forecastFailed, array $satelliteFailed): array
    {
        $failedCells = [];

        foreach ($cells as $cell) {
            $layers = [];

            if (isset($forecastFailed[$cell])) {
                $layers[] = self::FORECAST;
            }

            if (isset($satelliteFailed[$cell])) {
                $layers[] = self::SATELLITE;
            }

            if ($layers !== []) {
                $failedCells[$cell] = $layers;
            }
        }

        return $failedCells;
    }

    /**
     * @param  Layer  $layer
     * @param  list<string>  $cells
     */
    private function layerFailed(string $layer, array $cells, SourceUnavailable $e): void
    {
        Log::warning('series.layer_failed', ['layer' => $layer, 'cells' => $cells, 'reason' => $e->getMessage()]);
    }

    /**
     * The report of the run, finished now, logged as `series.fetch`.
     *
     * @param  array<string, list<Layer>>  $failedCells
     */
    private function report(int $cells, int $roofs, int $hoursWritten, array $failedCells): FetchReport
    {
        $report = new FetchReport($cells, $roofs, $hoursWritten, $failedCells, CarbonImmutable::now('UTC'));

        Log::info('series.fetch', [
            'cells' => $report->cells,
            'roofs' => $report->roofs,
            'hours_written' => $report->hoursWritten,
            'failed_cells' => $report->failedCells,
            'finished_at' => $report->finishedAt->toIso8601ZuluString(),
        ]);

        return $report;
    }
}
