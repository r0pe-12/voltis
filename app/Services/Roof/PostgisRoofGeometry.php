<?php

namespace App\Services\Roof;

use App\Contracts\Data\RoofAnalysis;
use App\Contracts\RoofGeometry;
use App\Support\Geo;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use LogicException;

/**
 * Area, ridge, slope aspect, centroid and the Montenegro check of a roof
 * outline, measured by PostGIS in one query (SPEC §6.1).
 *
 * The outline is checked and closed in PHP, then repaired by ST_MakeValid
 * with the structure method: the exterior rings of all parts are unioned and
 * the holes subtracted, so overlapping or nested parts count once and a hole
 * on a wall cuts a notch. A hole that is not covered by the exterior ring of
 * its own part is rejected, because what it removes is ambiguous (repair
 * methods disagree on it). The area and the oriented envelope are measured in
 * UTM zone 34N; the
 * bearings of the envelope sides are geodesic azimuths, so north is true
 * north (the UTM grid north is about 1.2° off in Podgorica). Which side
 * carries the ridge and which slope faces closer to south is decided in PHP
 * by RidgeOrientation. Results are never -0.0.
 *
 * @phpstan-type Position array{0: float, 1: float}
 * @phpstan-type Ring list<Position>
 * @phpstan-type PolygonRings list<Ring>
 * @phpstan-type Side array{lengthM: float, azimuthDeg: float}
 * @phpstan-type Metrics object{holes_inside_shells: bool, area_m2: ?float, centroid_lat: ?float, centroid_lng: ?float, first_side_m: ?float, first_side_azimuth_deg: ?float, second_side_m: ?float, second_side_azimuth_deg: ?float, in_montenegro: bool, border_loaded: bool}
 */
class PostgisRoofGeometry implements RoofGeometry
{
    /**
     * @var list<string>
     */
    private const array ROOF_TYPES = ['flat', 'mono', 'gable'];

    private const int STORAGE_SRID = 4326;

    /**
     * UTM zone 34N, in which areas and the oriented envelope are measured.
     */
    private const int METRIC_SRID = 32634;

    /**
     * ST_CollectionExtract type that keeps only polygons.
     */
    private const int POLYGON_TYPE = 3;

    /**
     * ST_MakeValid parameters. The structure method unions the exterior
     * rings and subtracts the holes; the default linework method applies an
     * even-odd rule, which returns the wrong area for overlapping or nested
     * parts and for holes that touch or cross a wall.
     */
    private const string MAKE_VALID_PARAMS = 'method=structure';

    /**
     * Envelope sides more than this much (relatively) shorter than the
     * longest side are no ridge candidates. An algorithmic tolerance for
     * near-square roofs, not a parameter from a source.
     */
    private const float RIDGE_TIE_TOLERANCE = 0.01;

    /**
     * RidgeOrientation::normalizeRidge rounds ridges to this many decimals,
     * so distances of slopes from south are compared at the same precision.
     */
    private const int RIDGE_DECIMALS = 1;

    private const int AREA_DECIMALS = 2;

    private const int COORDINATE_DECIMALS = 6;

    private const float SOUTH_COMPASS = 180.0;

    /**
     * @param  array<string, mixed>  $polygon  GeoJSON Polygon or MultiPolygon in 4326
     * @param  string  $roofType  flat, mono or gable
     * @param  float|null  $roofDirectionDeg  Overture `roof_direction` (compass bearing of the ridge, any range), when known
     *
     * @throws InvalidArgumentException when the roof type, the outline or the roof direction is unusable
     * @throws LogicException when the Montenegro border is not loaded
     */
    public function analyze(array $polygon, string $roofType, ?float $roofDirectionDeg): RoofAnalysis
    {
        if (! in_array($roofType, self::ROOF_TYPES, true)) {
            throw new InvalidArgumentException("Roof type must be flat, mono or gable, got \"{$roofType}\".");
        }

        if ($roofDirectionDeg !== null && ! is_finite($roofDirectionDeg)) {
            throw new InvalidArgumentException('Roof direction must be a finite number.');
        }

        $metrics = $this->measure($this->multiPolygon($polygon));

        if (! $metrics->holes_inside_shells) {
            throw new InvalidArgumentException('A hole of the roof outline is not inside its exterior ring, so the area it removes is ambiguous.');
        }

        $areaM2 = round($metrics->area_m2 ?? 0.0, self::AREA_DECIMALS);

        if ($areaM2 <= 0.0 || $metrics->centroid_lat === null || $metrics->centroid_lng === null) {
            throw new InvalidArgumentException('The roof outline encloses no area.');
        }

        if (! $metrics->border_loaded) {
            throw new LogicException('The Montenegro border is not loaded, so whether the roof lies in Montenegro is unknown.');
        }

        [$aspectDeg, $aspectSource, $ridgeBearingDeg] = match (true) {
            $roofType === 'flat' => [0.0, 'flat_default', null],
            $roofDirectionDeg !== null => $this->pitched(RidgeOrientation::normalizeRidge($roofDirectionDeg), 'roof_direction'),
            default => $this->pitched($this->ridgeFromEnvelope($this->sides($metrics)), 'oriented_envelope'),
        };

        return new RoofAnalysis(
            areaM2: $areaM2,
            aspectDeg: $aspectDeg,
            aspectSource: $aspectSource,
            ridgeBearingDeg: $ridgeBearingDeg,
            centroidLat: round($metrics->centroid_lat, self::COORDINATE_DECIMALS) + 0.0,
            centroidLng: round($metrics->centroid_lng, self::COORDINATE_DECIMALS) + 0.0,
            inMontenegro: $metrics->in_montenegro,
        );
    }

    /**
     * Aspect, aspect source and ridge of a pitched roof (mono or gable).
     *
     * @return array{0: float, 1: string, 2: float}
     */
    private function pitched(float $ridgeBearingDeg, string $source): array
    {
        return [RidgeOrientation::aspectFromRidge($ridgeBearingDeg), $source, $ridgeBearingDeg];
    }

    /**
     * The ridge out of the oriented envelope sides: of the sides at least
     * (1 − RIDGE_TIE_TOLERANCE) as long as the longest one, the side whose
     * chosen slope faces closest to south; on a tie the slope with the
     * smaller compass bearing (east of south) wins.
     *
     * @param  non-empty-list<Side>  $sides
     */
    private function ridgeFromEnvelope(array $sides): float
    {
        $longestM = max(array_column($sides, 'lengthM'));
        $best = null;

        foreach ($sides as $side) {
            if ($side['lengthM'] < (1.0 - self::RIDGE_TIE_TOLERANCE) * $longestM) {
                continue;
            }

            $ridge = RidgeOrientation::normalizeRidge($side['azimuthDeg']);
            $slope = RidgeOrientation::slopeCompass($ridge);
            $distance = round(abs($slope - self::SOUTH_COMPASS), self::RIDGE_DECIMALS);

            if ($best === null
                || $distance < $best['distance']
                || ($distance === $best['distance'] && $slope < $best['slope'])) {
                $best = ['ridge' => $ridge, 'slope' => $slope, 'distance' => $distance];
            }
        }

        if ($best === null) {
            throw new LogicException('The oriented envelope yielded no ridge candidate.');
        }

        return $best['ridge'];
    }

    /**
     * The two adjacent sides of the oriented envelope (corner 1 → 2 and
     * 2 → 3) with their UTM length and geodesic azimuth.
     *
     * @param  Metrics  $metrics
     * @return non-empty-list<Side>
     */
    private function sides(object $metrics): array
    {
        $sides = [];

        foreach ([
            [$metrics->first_side_m, $metrics->first_side_azimuth_deg],
            [$metrics->second_side_m, $metrics->second_side_azimuth_deg],
        ] as [$lengthM, $azimuthDeg]) {
            if ($lengthM !== null && $azimuthDeg !== null && $lengthM > 0.0) {
                $sides[] = ['lengthM' => $lengthM, 'azimuthDeg' => $azimuthDeg];
            }
        }

        if ($sides === []) {
            throw new InvalidArgumentException('The roof outline has no measurable sides.');
        }

        return $sides;
    }

    /**
     * Everything PostGIS measures, in one query. The outline enters as the
     * escaped GeoJSON expression of Geo::fromGeoJson; the SRIDs, the
     * extraction type and the ST_MakeValid parameters are bindings.
     *
     * `holes_inside_shells` is false when a hole that still encloses an
     * area after repair is not covered by the repaired exterior ring of its
     * own part. Touching the ring is allowed.
     *
     * @param  array{type: 'MultiPolygon', coordinates: list<PolygonRings>}  $multiPolygon
     * @return Metrics
     */
    private function measure(array $multiPolygon): object
    {
        $outline = Geo::fromGeoJson($multiPolygon)->getValue(DB::connection()->getQueryGrammar());

        $sql = <<<SQL
            WITH params AS (
                SELECT
                    CAST(? AS integer) AS storage_srid,
                    CAST(? AS integer) AS metric_srid,
                    CAST(? AS integer) AS polygon_type,
                    CAST(? AS text) AS make_valid_params
            ), input AS (
                SELECT {$outline} AS outline, storage_srid, metric_srid, polygon_type, make_valid_params
                FROM params
            ), shape AS (
                SELECT
                    ST_CollectionExtract(ST_MakeValid(outline, make_valid_params), polygon_type) AS geom,
                    NOT EXISTS (
                        SELECT 1
                        FROM ST_Dump(outline) AS part
                        CROSS JOIN LATERAL generate_series(1, ST_NumInteriorRings(part.geom)) AS hole_number
                        CROSS JOIN LATERAL (
                            SELECT ST_CollectionExtract(
                                ST_MakeValid(ST_MakePolygon(ST_InteriorRingN(part.geom, hole_number)), make_valid_params),
                                polygon_type
                            ) AS geom
                        ) AS hole
                        WHERE NOT ST_IsEmpty(hole.geom)
                            AND NOT ST_Covers(ST_MakeValid(ST_MakePolygon(ST_ExteriorRing(part.geom)), make_valid_params), hole.geom)
                    ) AS holes_inside_shells,
                    storage_srid,
                    metric_srid
                FROM input
            ), measured AS (
                SELECT
                    holes_inside_shells,
                    storage_srid,
                    ST_Area(ST_Transform(geom, metric_srid)) AS area_m2,
                    ST_Centroid(geom) AS centroid,
                    ST_ExteriorRing(ST_OrientedEnvelope(ST_Transform(geom, metric_srid))) AS envelope_ring
                FROM shape
            ), corners AS (
                SELECT
                    holes_inside_shells,
                    storage_srid,
                    area_m2,
                    centroid,
                    ST_PointN(envelope_ring, 1) AS corner_1,
                    ST_PointN(envelope_ring, 2) AS corner_2,
                    ST_PointN(envelope_ring, 3) AS corner_3
                FROM measured
            )
            SELECT
                holes_inside_shells,
                area_m2,
                ST_Y(centroid) AS centroid_lat,
                ST_X(centroid) AS centroid_lng,
                ST_Distance(corner_1, corner_2) AS first_side_m,
                degrees(ST_Azimuth(ST_Transform(corner_1, storage_srid)::geography, ST_Transform(corner_2, storage_srid)::geography)) AS first_side_azimuth_deg,
                ST_Distance(corner_2, corner_3) AS second_side_m,
                degrees(ST_Azimuth(ST_Transform(corner_2, storage_srid)::geography, ST_Transform(corner_3, storage_srid)::geography)) AS second_side_azimuth_deg,
                EXISTS (SELECT 1 FROM montenegro_border border_row WHERE ST_Intersects(border_row.geom, centroid)) AS in_montenegro,
                EXISTS (SELECT 1 FROM montenegro_border) AS border_loaded
            FROM corners
            SQL;

        /** @var Metrics|null $metrics */
        $metrics = DB::selectOne($sql, [self::STORAGE_SRID, self::METRIC_SRID, self::POLYGON_TYPE, self::MAKE_VALID_PARAMS]);

        if ($metrics === null) {
            throw new LogicException('The roof metrics query returned no row.');
        }

        return $metrics;
    }

    /**
     * The outline as a MultiPolygon of checked, closed rings in
     * `[lng, lat]` floats. Exterior rings need at least three distinct
     * points; holes with fewer enclose nothing and are dropped. An altitude
     * is accepted and dropped.
     *
     * @param  array<string, mixed>  $polygon
     * @return array{type: 'MultiPolygon', coordinates: list<PolygonRings>}
     */
    private function multiPolygon(array $polygon): array
    {
        $type = $polygon['type'] ?? null;
        $coordinates = $polygon['coordinates'] ?? null;

        if ($type !== 'Polygon' && $type !== 'MultiPolygon') {
            throw new InvalidArgumentException('The roof outline must be a GeoJSON Polygon or MultiPolygon.');
        }

        $parts = $type === 'Polygon' ? [$coordinates] : $coordinates;

        if (! is_array($parts) || ! array_is_list($parts) || $parts === []) {
            throw new InvalidArgumentException('The roof outline has no polygon.');
        }

        return ['type' => 'MultiPolygon', 'coordinates' => array_map($this->polygonRings(...), $parts)];
    }

    /**
     * @return PolygonRings
     */
    private function polygonRings(mixed $rings): array
    {
        if (! is_array($rings) || ! array_is_list($rings) || $rings === []) {
            throw new InvalidArgumentException('Every polygon of the roof outline needs an exterior ring.');
        }

        $checked = [];

        foreach ($rings as $index => $ring) {
            [$closed, $distinctPoints] = $this->closedRing($ring);

            if ($distinctPoints >= 3) {
                $checked[] = $closed;
            } elseif ($index === 0) {
                throw new InvalidArgumentException('The exterior ring of the roof outline needs at least three distinct points.');
            }
        }

        return $checked;
    }

    /**
     * The ring closed (the first point appended when the last one differs)
     * and the number of its distinct points.
     *
     * @return array{0: Ring, 1: int}
     */
    private function closedRing(mixed $ring): array
    {
        if (! is_array($ring) || ! array_is_list($ring) || $ring === []) {
            throw new InvalidArgumentException('Every ring of the roof outline needs points.');
        }

        $positions = array_map($this->position(...), $ring);

        if ($positions[0] !== $positions[count($positions) - 1]) {
            $positions[] = $positions[0];
        }

        $distinct = [];

        foreach ($positions as $position) {
            if (! in_array($position, $distinct, true)) {
                $distinct[] = $position;
            }
        }

        return [$positions, count($distinct)];
    }

    /**
     * @return Position
     */
    private function position(mixed $position): array
    {
        if (! is_array($position) || ! array_is_list($position) || count($position) < 2 || count($position) > 3) {
            throw new InvalidArgumentException('Every point of the roof outline must be [lng, lat] or [lng, lat, altitude].');
        }

        foreach ($position as $value) {
            if ((! is_int($value) && ! is_float($value)) || ! is_finite((float) $value)) {
                throw new InvalidArgumentException('Coordinates of the roof outline must be finite numbers.');
            }
        }

        $lng = (float) $position[0] + 0.0;
        $lat = (float) $position[1] + 0.0;

        if ($lng < -180.0 || $lng > 180.0 || $lat < -90.0 || $lat > 90.0) {
            throw new InvalidArgumentException("Point ({$lng}, {$lat}) of the roof outline is out of range: longitude must be within ±180 and latitude within ±90.");
        }

        return [$lng, $lat];
    }
}
