<?php

namespace App\Services\Sources\Emapa;

use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use App\Contracts\EmapaClient;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the emapa stream implements it.
 */
class HttpEmapaClient implements EmapaClient
{
    public function buildingAt(float $lat, float $lng): ?EmapaBuilding
    {
        throw new NotImplemented(__METHOD__);
    }

    public function parcelAt(float $lat, float $lng): ?EmapaParcel
    {
        throw new NotImplemented(__METHOD__);
    }
}
