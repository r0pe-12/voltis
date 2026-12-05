<?php

namespace App\Services\Sources\Pvgis;

use App\Contracts\Data\OptimalAngles;
use App\Contracts\Data\PvcalcRequest;
use App\Contracts\Data\PvcalcResult;
use App\Contracts\PvgisClient;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the pvgis-assess stream implements it.
 */
class HttpPvgisClient implements PvgisClient
{
    public function pvcalc(PvcalcRequest $r): PvcalcResult
    {
        throw new NotImplemented(__METHOD__);
    }

    public function horizon(float $lat, float $lng): array
    {
        throw new NotImplemented(__METHOD__);
    }

    public function optimalAngles(float $lat, float $lng): OptimalAngles
    {
        throw new NotImplemented(__METHOD__);
    }

    public function tmy(float $lat, float $lng): array
    {
        throw new NotImplemented(__METHOD__);
    }
}
