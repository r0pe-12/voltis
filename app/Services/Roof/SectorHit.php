<?php

namespace App\Services\Roof;

/**
 * One neighbouring building in one of the 36 horizon sectors.
 */
final readonly class SectorHit
{
    /**
     * @param  int  $directionDeg  sector centre, compass degrees 0, 10, …, 350 (0 = north, clockwise)
     * @param  string  $buildingId  Overture id, or "emapa:<id>" for a cached eMapa building without an Overture pair
     * @param  float  $distanceM  geodesic distance from the roof point to the part of the building inside the sector
     * @param  float|null  $heightM  Overture height; null for an eMapa building without a pair
     * @param  int|null  $numFloors  Overture number of floors; null for an eMapa building without a pair
     * @param  float  $pointLat  latitude of ST_PointOnSurface of the building
     * @param  float  $pointLng  longitude of ST_PointOnSurface of the building
     * @param  int|null  $emapaId  id of the cached eMapa row: the pair of an Overture building, or the building itself
     * @param  float|null  $emapaHeightM  height of that cached eMapa row
     */
    public function __construct(
        public int $directionDeg,
        public string $buildingId,
        public float $distanceM,
        public ?float $heightM,
        public ?int $numFloors,
        public float $pointLat,
        public float $pointLng,
        public ?int $emapaId,
        public ?float $emapaHeightM,
    ) {}
}
