<?php

namespace App\Services\Sources\Nominatim;

use App\Contracts\NominatimClient;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the geocode-sources stream implements it.
 */
class HttpNominatimClient implements NominatimClient
{
    public function search(string $query): array
    {
        throw new NotImplemented(__METHOD__);
    }
}
