<?php

namespace App\Services\Buildings;

use App\Contracts\BuildingRepository;
use App\Contracts\Data\BuildingAt;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the buildings-import stream implements it.
 */
class PostgisBuildingRepository implements BuildingRepository
{
    public function at(float $lat, float $lng): ?BuildingAt
    {
        throw new NotImplemented(__METHOD__);
    }
}
