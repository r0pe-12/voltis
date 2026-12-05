<?php

namespace App\Contracts\Data;

/**
 * The yearly yield of pv-engine next to the PVGIS one.
 */
final readonly class ValidateResult
{
    public function __construct(
        public float $engineKwhYear,
        public float $pvgisKwhYear,
        public float $diffPct,
    ) {}
}
