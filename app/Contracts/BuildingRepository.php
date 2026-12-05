<?php

namespace App\Contracts;

use App\Contracts\Data\BuildingAt;

/**
 * The building at a clicked point (design spec §5.3).
 */
interface BuildingRepository
{
    /**
     * The eMapa building at the point (stored in `buildings_emapa`), else the
     * Overture building that contains it, else null.
     */
    public function at(float $lat, float $lng): ?BuildingAt;
}
