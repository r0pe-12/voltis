<?php

namespace App\Contracts\Data;

/**
 * A place an address search found.
 */
final readonly class GeocodeCandidate
{
    /**
     * @param  string  $source  emapa or nominatim
     */
    public function __construct(
        public string $label,
        public float $lat,
        public float $lng,
        public string $source,
    ) {}
}
