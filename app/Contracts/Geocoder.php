<?php

namespace App\Contracts;

use App\Contracts\Data\GeocodeCandidate;

/**
 * Address search: own addresses first, then streets, then Nominatim.
 */
interface Geocoder
{
    /**
     * @return list<GeocodeCandidate>
     */
    public function search(string $query): array;
}
