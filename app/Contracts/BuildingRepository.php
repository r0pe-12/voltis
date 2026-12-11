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
     *
     * With the Overture id of the building drawn under the click (in a tilted
     * 3D view the clicked ground point may lie behind it), the point is moved
     * into that building when it lies outside, and that building is the
     * Overture answer. An unknown id leaves the point as clicked.
     */
    public function at(float $lat, float $lng, ?string $buildingId = null): ?BuildingAt;
}
