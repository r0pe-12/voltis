<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Thrown when a public data source (PVGIS, Open-Meteo, eMapa, Nominatim...)
 * does not answer usably, so the caller can fall back to the last stored value.
 */
class SourceUnavailable extends RuntimeException
{
    public function __construct(public readonly string $source, public readonly string $reason)
    {
        parent::__construct("Source [{$source}] is unavailable: {$reason}");
    }
}
