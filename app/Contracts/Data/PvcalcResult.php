<?php

namespace App\Contracts\Data;

use Carbon\CarbonImmutable;

/**
 * The yield PVGIS PVcalc gave.
 */
final readonly class PvcalcResult
{
    /**
     * @param  list<float>  $kwhMonth  12 monthly yields, January first
     */
    public function __construct(
        public float $kwhYear,
        public array $kwhMonth,
        public float $specificYield,
        public CarbonImmutable $fetchedAt,
        public string $sourceVersion,
    ) {}
}
