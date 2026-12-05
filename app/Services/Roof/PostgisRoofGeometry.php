<?php

namespace App\Services\Roof;

use App\Contracts\Data\RoofAnalysis;
use App\Contracts\RoofGeometry;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the roof-geometry stream implements it.
 */
class PostgisRoofGeometry implements RoofGeometry
{
    public function analyze(array $polygon, string $roofType, ?float $roofDirectionDeg): RoofAnalysis
    {
        throw new NotImplemented(__METHOD__);
    }
}
