<?php

namespace App\Contracts;

use App\Contracts\Data\RadiationHour;
use App\Contracts\Data\WeatherHour;
use Carbon\CarbonImmutable;

/**
 * Open-Meteo: the forecast and the satellite radiation of grid cells.
 */
interface OpenMeteoClient
{
    /**
     * The forecast of every cell (`past_days=1`, `forecast_days=2`).
     *
     * @param  list<string>  $cells  grid cells (App\Support\GridCell)
     * @return array<string, list<WeatherHour>> cell ⇒ its hours
     */
    public function forecast(array $cells): array;

    /**
     * The forecast of every cell with `$from < ts ≤ $to`, for a window that
     * also reaches into the past (`start_date`/`end_date`): Open-Meteo serves
     * the past hours from its archive of earlier forecasts.
     *
     * @param  list<string>  $cells  grid cells (App\Support\GridCell)
     * @return array<string, list<WeatherHour>> cell ⇒ its hours
     */
    public function forecastBetween(array $cells, CarbonImmutable $from, CarbonImmutable $to): array;

    /**
     * The satellite radiation of the cell between the two moments.
     *
     * @return list<RadiationHour>
     */
    public function satellite(string $cell, CarbonImmutable $from, CarbonImmutable $to): array;
}
