<?php

namespace App\Contracts;

use App\Contracts\Data\OptimalAngles;
use App\Contracts\Data\PvcalcRequest;
use App\Contracts\Data\PvcalcResult;
use App\Contracts\Data\WeatherHour;

/**
 * PVGIS (JRC): yield, terrain horizon, optimal angles and the typical
 * meteorological year of a point.
 */
interface PvgisClient
{
    /**
     * The yearly and monthly yield of a system (PVcalc).
     */
    public function pvcalc(PvcalcRequest $r): PvcalcResult;

    /**
     * The terrain horizon of the point: 36 elevations in degrees, from north,
     * clockwise, every 10°.
     *
     * @return list<float>
     */
    public function horizon(float $lat, float $lng): array;

    /**
     * The optimal tilt and aspect of the point and their specific yield.
     */
    public function optimalAngles(float $lat, float $lng): OptimalAngles;

    /**
     * The typical meteorological year of the point, hour by hour, with
     * `ts = time(UTC) + irradiance_time_offset h + 30 min`, so that
     * `ts − 30 min` is the moment of the PVGIS irradiance.
     *
     * @return list<WeatherHour>
     */
    public function tmy(float $lat, float $lng): array;
}
