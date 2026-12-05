<?php

namespace App\Contracts\Data;

/**
 * A building from the eMapa layer `objekti`.
 */
final readonly class EmapaBuilding
{
    /**
     * @param  array<string, mixed>  $geometry  GeoJSON in 4326
     */
    public function __construct(
        public int $id,
        public string $parcelNo,
        public string $cadastralMunicipality,
        public string $municipality,
        public float $areaM2,
        public ?float $heightM,
        public ?string $roofCode,
        public array $geometry,
    ) {}
}
