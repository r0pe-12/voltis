<?php

namespace App\Services\Geocoding;

use App\Contracts\Geocoder;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the geocode-sources stream implements it.
 */
class LocalFirstGeocoder implements Geocoder
{
    public function search(string $query): array
    {
        throw new NotImplemented(__METHOD__);
    }
}
