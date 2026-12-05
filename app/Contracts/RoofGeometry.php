<?php

namespace App\Contracts;

use App\Contracts\Data\RoofAnalysis;

/**
 * Area, aspect, ridge and centroid of a roof outline.
 */
interface RoofGeometry
{
    /**
     * @param  array<string, mixed>  $polygon  GeoJSON Polygon or MultiPolygon in 4326
     * @param  string  $roofType  flat, mono or gable
     * @param  float|null  $roofDirectionDeg  Overture `roof_direction`, when known
     */
    public function analyze(array $polygon, string $roofType, ?float $roofDirectionDeg): RoofAnalysis;
}
