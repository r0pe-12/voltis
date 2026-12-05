<?php

namespace App\Contracts\Data;

/**
 * Area, aspect (PVGIS convention), ridge and centroid of a roof outline.
 */
final readonly class RoofAnalysis
{
    /**
     * @param  string  $aspectSource  roof_direction, oriented_envelope, flat_default, emapa or user
     */
    public function __construct(
        public float $areaM2,
        public float $aspectDeg,
        public string $aspectSource,
        public ?float $ridgeBearingDeg,
        public float $centroidLat,
        public float $centroidLng,
        public bool $inMontenegro,
    ) {}
}
