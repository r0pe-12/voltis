<?php

namespace App\Services\Sources\Emapa;

use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use Illuminate\Support\Facades\Log;
use UnexpectedValueException;

/**
 * Maps the first feature of a per-click eMapa answer (layers objekti and
 * parcele) to the phase A DTOs; geometry goes from EPSG:3857 to 4326.
 *
 * A feature without a required value gives null and an
 * emapa_unexpected_payload warning, so the click falls back to Overture; an
 * empty collection gives null without a warning.
 */
final class EmapaFeatureMapper
{
    private const string BUILDING_LAYER = 'objekti';

    private const string PARCEL_LAYER = 'parcele';

    private const string ID = 'id';

    private const string GEOMETRY = 'geometry';

    private const string PARCEL_NO = 'Broj_parcele';

    private const string CADASTRAL_MUNICIPALITY = 'Katastarska_opština';

    private const string MUNICIPALITY = 'Opština';

    private const string AREA = 'Površina';

    private const string HEIGHT = 'h';

    private const string ROOF_CODE = 'hs';

    /**
     * The accepted geometry types, with how many levels of lists wrap each position.
     */
    private const array POLYGON_DEPTHS = ['Polygon' => 2, 'MultiPolygon' => 3];

    /**
     * @param  array<string, mixed>  $collection  decoded FeatureCollection of the layer objekti
     */
    public function building(array $collection): ?EmapaBuilding
    {
        $feature = $collection['features'][0] ?? null;

        if ($feature === null) {
            return null;
        }

        $properties = $this->properties($feature);

        try {
            return new EmapaBuilding(
                id: $this->id($feature),
                parcelNo: $this->text($properties, self::PARCEL_NO),
                cadastralMunicipality: $this->text($properties, self::CADASTRAL_MUNICIPALITY),
                municipality: $this->text($properties, self::MUNICIPALITY),
                areaM2: $this->area($properties),
                heightM: $this->height($properties),
                roofCode: $this->roofCode($properties),
                geometry: $this->geometry($feature),
            );
        } catch (UnexpectedValueException $missing) {
            return $this->unexpected(self::BUILDING_LAYER, $missing);
        }
    }

    /**
     * @param  array<string, mixed>  $collection  decoded FeatureCollection of the layer parcele
     */
    public function parcel(array $collection): ?EmapaParcel
    {
        $feature = $collection['features'][0] ?? null;

        if ($feature === null) {
            return null;
        }

        $properties = $this->properties($feature);

        try {
            return new EmapaParcel(
                id: $this->id($feature),
                parcelNo: $this->text($properties, self::PARCEL_NO),
                cadastralMunicipality: $this->text($properties, self::CADASTRAL_MUNICIPALITY),
                municipality: $this->text($properties, self::MUNICIPALITY),
                geometry: $this->geometry($feature),
            );
        } catch (UnexpectedValueException $missing) {
            return $this->unexpected(self::PARCEL_LAYER, $missing);
        }
    }

    /**
     * @return array<mixed>
     */
    private function properties(mixed $feature): array
    {
        $properties = is_array($feature) ? ($feature['properties'] ?? null) : null;

        return is_array($properties) ? $properties : [];
    }

    /**
     * @throws UnexpectedValueException with the eMapa key when the feature has no integer id
     */
    private function id(mixed $feature): int
    {
        $id = is_array($feature) ? ($feature[self::ID] ?? null) : null;

        if (! is_int($id)) {
            throw new UnexpectedValueException(self::ID);
        }

        return $id;
    }

    /**
     * @param  array<mixed>  $properties
     *
     * @throws UnexpectedValueException with the eMapa key when the value is not a non-blank string
     */
    private function text(array $properties, string $key): string
    {
        $value = $properties[$key] ?? null;

        if (! is_string($value) || trim($value) === '') {
            throw new UnexpectedValueException($key);
        }

        return trim($value);
    }

    /**
     * Površina is a string ("159.93", sometimes "159,93") or a number.
     *
     * @param  array<mixed>  $properties
     *
     * @throws UnexpectedValueException with the eMapa key unless the area is a finite number above 0
     */
    private function area(array $properties): float
    {
        $area = $properties[self::AREA] ?? null;
        $area = is_string($area) ? str_replace(',', '.', $area) : $area;

        if (! is_numeric($area) || ! is_finite((float) $area) || (float) $area <= 0) {
            throw new UnexpectedValueException(self::AREA);
        }

        return (float) $area;
    }

    /**
     * @param  array<mixed>  $properties
     */
    private function height(array $properties): ?float
    {
        $height = $properties[self::HEIGHT] ?? null;

        return (is_int($height) || is_float($height)) && $height > 0 ? (float) $height : null;
    }

    /**
     * @param  array<mixed>  $properties
     */
    private function roofCode(array $properties): ?string
    {
        $code = $properties[self::ROOF_CODE] ?? null;

        return is_string($code) && trim($code) !== '' ? trim($code) : null;
    }

    /**
     * @return array{type: string, coordinates: array<mixed>} GeoJSON in 4326
     *
     * @throws UnexpectedValueException with the eMapa key unless the geometry is a Polygon or MultiPolygon with well-formed coordinates
     */
    private function geometry(mixed $feature): array
    {
        $geometry = is_array($feature) ? ($feature[self::GEOMETRY] ?? null) : null;
        $type = is_array($geometry) ? ($geometry['type'] ?? null) : null;
        $coordinates = is_array($geometry) ? ($geometry['coordinates'] ?? null) : null;

        if (! is_string($type) || ! isset(self::POLYGON_DEPTHS[$type]) || ! $this->hasPositions($coordinates, self::POLYGON_DEPTHS[$type])) {
            throw new UnexpectedValueException(self::GEOMETRY);
        }

        return WebMercator::toWgs84(['type' => $type, 'coordinates' => $coordinates]);
    }

    /**
     * Non-empty lists nested $depth levels deep around positions of at least two numbers.
     *
     * @phpstan-assert-if-true array<mixed> $coordinates
     */
    private function hasPositions(mixed $coordinates, int $depth): bool
    {
        if (! is_array($coordinates) || ! array_is_list($coordinates) || count($coordinates) < ($depth === 0 ? 2 : 1)) {
            return false;
        }

        foreach ($coordinates as $value) {
            $valid = $depth === 0 ? is_int($value) || is_float($value) : $this->hasPositions($value, $depth - 1);

            if (! $valid) {
                return false;
            }
        }

        return true;
    }

    private function unexpected(string $layer, UnexpectedValueException $missing): null
    {
        Log::warning('emapa_unexpected_payload', ['layer' => $layer, 'field' => $missing->getMessage()]);

        return null;
    }
}
