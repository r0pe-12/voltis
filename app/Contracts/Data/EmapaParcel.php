<?php

namespace App\Contracts\Data;

/**
 * A parcel from the eMapa layer `parcele`.
 */
final readonly class EmapaParcel
{
    /**
     * @param  array<string, mixed>  $geometry  GeoJSON in 4326
     */
    public function __construct(
        public int $id,
        public string $parcelNo,
        public string $cadastralMunicipality,
        public string $municipality,
        public array $geometry,
    ) {}
}
