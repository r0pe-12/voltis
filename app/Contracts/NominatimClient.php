<?php

namespace App\Contracts;

use App\Contracts\Data\GeocodeCandidate;

/**
 * Nominatim (OpenStreetMap): the fallback for addresses Voltis cannot find
 * in its own tables.
 */
interface NominatimClient
{
    /**
     * @return list<GeocodeCandidate>
     */
    public function search(string $query): array;
}
