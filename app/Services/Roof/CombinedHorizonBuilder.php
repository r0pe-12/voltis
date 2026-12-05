<?php

namespace App\Services\Roof;

use App\Contracts\Data\HorizonResult;
use App\Contracts\HorizonBuilder;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the roof-geometry stream implements it.
 */
class CombinedHorizonBuilder implements HorizonBuilder
{
    public function build(float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey): HorizonResult
    {
        throw new NotImplemented(__METHOD__);
    }
}
