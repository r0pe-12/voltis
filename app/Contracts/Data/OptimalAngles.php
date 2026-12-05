<?php

namespace App\Contracts\Data;

/**
 * The optimal tilt and aspect (PVGIS convention) of a point and their
 * specific yield.
 */
final readonly class OptimalAngles
{
    public function __construct(
        public float $tiltDeg,
        public float $aspectDeg,
        public float $specificYield,
    ) {}
}
