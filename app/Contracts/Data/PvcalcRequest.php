<?php

namespace App\Contracts\Data;

/**
 * A PVGIS PVcalc request. The aspect is in the PVGIS convention (0 = south,
 * −90 = east, 90 = west).
 */
final readonly class PvcalcRequest
{
    /**
     * @param  float  $lossPct  system loss in percent
     * @param  list<float>|null  $horizon36  36 elevations from north, clockwise, every 10°
     */
    public function __construct(
        public float $lat,
        public float $lng,
        public float $tiltDeg,
        public float $aspectDeg,
        public float $kwp,
        public float $lossPct,
        public ?array $horizon36,
    ) {}
}
