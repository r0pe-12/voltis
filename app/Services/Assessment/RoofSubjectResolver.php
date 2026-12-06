<?php

namespace App\Services\Assessment;

use App\Contracts\Data\AssessInput;
use App\Exceptions\MissingParameter;
use App\Models\Building;
use App\Models\BuildingEmapa;
use App\Support\Geo;
use App\Support\ImportBbox;
use App\Support\Parameters;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Turns an assessment request into its roof subject. eMapa comes only from
 * the cached `buildings_emapa` row and Overture from `buildings`; nothing
 * here calls a source.
 *
 * - Outline: the sent `polygon` when there is one: `user` for a drawn roof or
 *   an eMapa building, `overture` for a part of the Overture building
 *   `building_id` (it must intersect that building). Without `polygon` the
 *   eMapa outline, else the Overture outline.
 * - Ridge (`roofDirectionDeg`): Overture `roof_direction` of `building_id`.
 * - Cadastral area: eMapa `area_m2` of `emapa_building_id`.
 * - Height, the first value above 0: eMapa `height_m`, Overture `height`,
 *   Overture `num_floors` × `floor_height`, `assumed_building_height`, else
 *   none.
 * - Exclusion key for the buildings horizon: `emapa:<id>`, else
 *   `overture:<id>`, else none.
 *
 * A sent outline must be GeoJSON with finite `[lng, lat]` points inside the
 * import box and at most MAX_OUTLINE_POINTS points; otherwise, and when no
 * outline can be found at all, the request fails on `polygon` with T3 before
 * the outline reaches PostGIS.
 *
 * @phpstan-type EmapaRow array{area_m2: float, height_m: float|null, outline: array<string, mixed>}
 * @phpstan-type OvertureRow array{height: float|null, num_floors: int|null, roof_direction: float|null, outline: array<string, mixed>}
 */
class RoofSubjectResolver
{
    /**
     * The most rings of a sent Polygon. AssessRequest takes it as the `max`
     * of `polygon.coordinates`, so both share one limit.
     */
    public const int MAX_OUTLINE_RINGS = 50;

    /**
     * The most points of one ring of a sent Polygon. AssessRequest takes it
     * as the `max` of `polygon.coordinates.*`.
     */
    public const int MAX_RING_POINTS = 1000;

    /**
     * The most points a Polygon that passes AssessRequest can carry; the
     * bound for any sent outline, MultiPolygon included.
     */
    public const int MAX_OUTLINE_POINTS = self::MAX_OUTLINE_RINGS * self::MAX_RING_POINTS;

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * @throws ModelNotFoundException when `building_id` or `emapa_building_id` is not stored
     * @throws ValidationException on `polygon` (T3) when the sent outline is unusable, misses the Overture building or there is no outline
     * @throws MissingParameter when a height parameter it needs has no row
     */
    public function resolve(AssessInput $in): RoofSubject
    {
        if ($in->polygon !== null) {
            $this->guardOutline($in->polygon);
        }

        $emapa = $in->emapaBuildingId === null ? null : $this->emapaRow($in->emapaBuildingId);
        $overture = $in->buildingId === null ? null : $this->overtureRow($in->buildingId);

        [$polygon, $outlineSource] = $this->outline($in, $emapa, $overture);
        [$roofHeightM, $roofHeightSrc] = $this->height($emapa, $overture);

        return new RoofSubject(
            polygon: $polygon,
            roofDirectionDeg: $overture['roof_direction'] ?? null,
            outlineSource: $outlineSource,
            cadastralAreaM2: $emapa['area_m2'] ?? null,
            roofHeightM: $roofHeightM,
            roofHeightSrc: $roofHeightSrc,
            buildingId: $in->buildingId,
            emapaBuildingId: $in->emapaBuildingId,
            excludeBuildingKey: match (true) {
                $in->emapaBuildingId !== null => 'emapa:'.$in->emapaBuildingId,
                $in->buildingId !== null => 'overture:'.$in->buildingId,
                default => null,
            },
        );
    }

    /**
     * @param  EmapaRow|null  $emapa
     * @param  OvertureRow|null  $overture
     * @return array{0: array<string, mixed>, 1: string}
     *
     * @throws ValidationException
     */
    private function outline(AssessInput $in, ?array $emapa, ?array $overture): array
    {
        if ($in->polygon !== null && $in->buildingId !== null) {
            if (! $this->intersectsOverture($in->polygon, $in->buildingId)) {
                throw self::invalidOutline();
            }

            return [$in->polygon, 'overture'];
        }

        return match (true) {
            $in->polygon !== null => [$in->polygon, 'user'],
            $emapa !== null => [$emapa['outline'], 'emapa'],
            $overture !== null => [$overture['outline'], 'overture'],
            default => throw self::invalidOutline(),
        };
    }

    /**
     * @param  EmapaRow|null  $emapa
     * @param  OvertureRow|null  $overture
     * @return array{0: float|null, 1: string|null}
     *
     * @throws MissingParameter
     */
    private function height(?array $emapa, ?array $overture): array
    {
        $emapaHeightM = $emapa['height_m'] ?? null;

        if (self::isPositive($emapaHeightM)) {
            return [$emapaHeightM, 'emapa'];
        }

        $overtureHeightM = $overture['height'] ?? null;

        if (self::isPositive($overtureHeightM)) {
            return [$overtureHeightM, 'overture'];
        }

        $numFloors = $overture['num_floors'] ?? null;
        $floorHeightM = $numFloors !== null && $numFloors > 0 ? $this->parameters->value('floor_height') : null;

        if ($numFloors !== null && self::isPositive($floorHeightM)) {
            return [$numFloors * $floorHeightM, 'param:floor_height'];
        }

        $assumedHeightM = $this->parameters->value('assumed_building_height');

        if (self::isPositive($assumedHeightM)) {
            return [$assumedHeightM, 'param:assumed_building_height'];
        }

        return [null, null];
    }

    /**
     * Whether the sent outline (repaired by ST_MakeValid, which also closes
     * open rings) intersects the stored Overture building. The outline
     * enters as the escaped GeoJSON expression of Geo::fromGeoJson, the id
     * as a binding.
     *
     * @param  array<string, mixed>  $polygon
     */
    private function intersectsOverture(array $polygon, string $buildingId): bool
    {
        $outline = Geo::fromGeoJson($polygon)->getValue(DB::connection()->getQueryGrammar());

        return DB::scalar(
            "SELECT EXISTS (SELECT 1 FROM buildings WHERE id = ? AND ST_Intersects(geom, ST_MakeValid({$outline})))",
            [$buildingId],
        ) === true;
    }

    /**
     * @return EmapaRow
     *
     * @throws ModelNotFoundException
     */
    private function emapaRow(int $id): array
    {
        $building = BuildingEmapa::query()
            ->select(['area_m2', 'height_m', Geo::selectGeoJson('geom', 'outline')])
            ->findOrFail($id);

        return [
            'area_m2' => (float) $building->area_m2,
            'height_m' => $building->height_m === null ? null : (float) $building->height_m,
            'outline' => self::decodeOutline($building->getAttribute('outline')),
        ];
    }

    /**
     * @return OvertureRow
     *
     * @throws ModelNotFoundException
     */
    private function overtureRow(string $id): array
    {
        $building = Building::query()
            ->select(['height', 'num_floors', 'roof_direction', Geo::selectGeoJson('geom', 'outline')])
            ->findOrFail($id);

        return [
            'height' => $building->height === null ? null : (float) $building->height,
            'num_floors' => $building->num_floors === null ? null : (int) $building->num_floors,
            'roof_direction' => $building->roof_direction === null ? null : (float) $building->roof_direction,
            'outline' => self::decodeOutline($building->getAttribute('outline')),
        ];
    }

    /**
     * Rejects a sent outline that PostGIS could not read or that lies
     * outside the import box, before any query sees it.
     *
     * @param  array<string, mixed>  $polygon
     *
     * @throws ValidationException
     */
    private function guardOutline(array $polygon): void
    {
        $parts = match ($polygon['type'] ?? null) {
            'Polygon' => [$polygon['coordinates'] ?? null],
            'MultiPolygon' => $polygon['coordinates'] ?? null,
            default => null,
        };

        if (! is_array($parts) || ! array_is_list($parts)) {
            throw self::invalidOutline();
        }

        $positions = [];

        foreach ($parts as $rings) {
            if (! is_array($rings) || ! array_is_list($rings)) {
                throw self::invalidOutline();
            }

            foreach ($rings as $ring) {
                if (! is_array($ring) || ! array_is_list($ring) || count($positions) + count($ring) > self::MAX_OUTLINE_POINTS) {
                    throw self::invalidOutline();
                }

                array_push($positions, ...$ring);
            }
        }

        foreach ($positions as $position) {
            if (! self::isPositionInImportBox($position)) {
                throw self::invalidOutline();
            }
        }
    }

    /**
     * Whether the value is `[lng, lat]` or `[lng, lat, altitude]` of finite
     * numbers with the point inside the import box.
     */
    private static function isPositionInImportBox(mixed $position): bool
    {
        if (! is_array($position) || ! array_is_list($position) || count($position) < 2 || count($position) > 3) {
            return false;
        }

        foreach ($position as $value) {
            if ((! is_int($value) && ! is_float($value)) || ! is_finite((float) $value)) {
                return false;
            }
        }

        return ImportBbox::contains((float) $position[1], (float) $position[0]);
    }

    /**
     * @return array<string, mixed>
     */
    private static function decodeOutline(mixed $geoJson): array
    {
        /** @var array<string, mixed> $outline */
        $outline = json_decode((string) $geoJson, associative: true, flags: JSON_THROW_ON_ERROR);

        return $outline;
    }

    /**
     * @phpstan-assert-if-true float $value
     */
    private static function isPositive(?float $value): bool
    {
        return $value !== null && is_finite($value) && $value > 0.0;
    }

    private static function invalidOutline(): ValidationException
    {
        return ValidationException::withMessages(['polygon' => [AssessmentMessages::INVALID_OUTLINE]]);
    }
}
