<?php

namespace App\Contracts;

use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;

/**
 * eMapa (cadastre): the building and the parcel at a point.
 */
interface EmapaClient
{
    /**
     * The building at the point; null when there is none and on every
     * non-200 answer.
     */
    public function buildingAt(float $lat, float $lng): ?EmapaBuilding;

    /**
     * The parcel at the point; null when there is none and on every non-200
     * answer.
     */
    public function parcelAt(float $lat, float $lng): ?EmapaParcel;
}
