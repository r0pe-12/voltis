<?php

namespace App\Contracts\Data;

use Carbon\CarbonImmutable;

/**
 * One hour of satellite radiation. `ts` is the end of the hour in UTC
 * (Open-Meteo convention), so the moment of the radiation is `ts − 30 min`.
 */
final readonly class RadiationHour
{
    public function __construct(
        public CarbonImmutable $ts,
        public float $ghi,
        public float $dni,
        public float $dhi,
    ) {}
}
