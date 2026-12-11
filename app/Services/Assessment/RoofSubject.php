<?php

namespace App\Services\Assessment;

/**
 * What an assessment is about: the roof outline and where it came from, the
 * cadastral area and the building height when they are known, the building
 * ids and the key of the building the buildings horizon leaves out.
 */
final readonly class RoofSubject
{
    /**
     * @param  array<string, mixed>  $polygon  GeoJSON Polygon or MultiPolygon in 4326
     * @param  float|null  $roofDirectionDeg  Overture `roof_direction` of the building
     * @param  string  $outlineSource  emapa, overture or user
     * @param  float|null  $cadastralAreaM2  eMapa `area_m2` of the building
     * @param  string|null  $roofHeightSrc  source key of the height: emapa, overture, param:floor_height or param:assumed_building_height
     * @param  string|null  $excludeBuildingKey  emapa:<id> or overture:<id>
     */
    public function __construct(
        public array $polygon,
        public ?float $roofDirectionDeg,
        public string $outlineSource,
        public ?float $cadastralAreaM2,
        public ?float $roofHeightM,
        public ?string $roofHeightSrc,
        public ?string $buildingId,
        public ?int $emapaBuildingId,
        public ?string $excludeBuildingKey,
    ) {}
}
