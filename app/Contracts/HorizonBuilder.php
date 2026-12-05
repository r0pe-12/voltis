<?php

namespace App\Contracts;

use App\Contracts\Data\HorizonResult;

/**
 * The horizon of a roof: terrain (PVGIS) and neighbouring buildings.
 * Neighbours come only from the database (`buildings`, `buildings_emapa`);
 * eMapa is never asked.
 */
interface HorizonBuilder
{
    /**
     * @param  float  $roofHeightM  0 or less means unknown, which gives `buildings36 = null`
     * @param  string|null  $excludeBuildingKey  `'overture:<id>'`, `'emapa:<id>'` or null: the building the roof is on
     */
    public function build(float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey): HorizonResult;
}
