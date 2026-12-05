<?php

namespace App\Contracts\Data;

use Carbon\CarbonImmutable;

/**
 * One hour of weather. `ts` is the end of the hour in UTC (Open-Meteo
 * convention), so the moment of the radiation is `ts − 30 min`. For the PVGIS
 * typical meteorological year `ts = time(UTC) + irradiance_time_offset h +
 * 30 min`, so that `ts − 30 min` hits the moment of the PVGIS radiation.
 */
final readonly class WeatherHour
{
    public function __construct(
        public CarbonImmutable $ts,
        public float $ghi,
        public float $dni,
        public float $dhi,
        public float $tempC,
        public float $windMs,
    ) {}
}
