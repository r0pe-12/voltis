<?php

namespace App\Contracts\Data;

/**
 * The building at a clicked point, with the fields its source has (the rest
 * are null).
 */
final readonly class BuildingAt
{
    /**
     * @param  string  $source  emapa or overture
     * @param  array<string, mixed>  $geometry  GeoJSON in 4326
     * @param  array{id: int|null, parcel_no: string, cadastral_municipality: string, municipality: string}|null  $parcel
     * @param  string|null  $buildingClass  Overture `class`
     */
    public function __construct(
        public string $source,
        public array $geometry,
        public ?float $areaM2,
        public ?float $heightM,
        public ?int $numFloors,
        public ?string $roofShape,
        public ?string $roofCode,
        public ?float $roofDirectionDeg,
        public ?array $parcel,
        public ?string $buildingId,
        public ?int $emapaId,
        public ?string $buildingClass = null,
    ) {}
}
