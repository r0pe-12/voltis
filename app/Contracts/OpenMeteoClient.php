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
     * The satellite radiation of the cell between the two moments.
     *
     * @return list<RadiationHour>
     */
    public function satellite(string $cell, CarbonImmutable $from, CarbonImmutable $to): array;
}
