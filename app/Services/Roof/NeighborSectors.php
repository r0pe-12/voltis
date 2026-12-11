<?php

namespace App\Services\Roof;

use App\Support\Geo;
use App\Support\ImportBbox;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Neighbouring buildings around a roof point, per horizon sector, read only
 * from the database: Overture `buildings` and the cached eMapa rows in
 * `buildings_emapa` (eMapa itself is never called).
 *
 * A cached eMapa building that contains ST_PointOnSurface of an Overture
 * building is that building's pair: it only lends the Overture neighbour its
 * id and height and is never counted on its own. A cached eMapa building
 * without a pair is a neighbour with its own outline and height. eMapa
 * outlines are cached as delivered, without ST_MakeValid, so such a
 * neighbour's outline is repaired (polygonal part of ST_MakeValid) before it
 * is cut by the sectors: one self-crossing outline would otherwise make GEOS
 * fail the whole scan. Overture outlines are already repaired on import.
 *
 * Sector d (0, 10, …, 350, compass degrees from true north, clockwise) is the
 * wedge from the roof point through the geodesic points at the search radius
 * in the directions d − 5, d and d + 5, so sector 0 covers 355°–5°.
 *
 * @phpstan-type Row object{direction_deg: int|string, building_id: string, distance_m: float|string, height_m: float|string|null, num_floors: int|string|null, point_lat: float|string, point_lng: float|string, emapa_id: int|string|null, emapa_height_m: float|string|null}
 */
class NeighborSectors
{
    /**
     * Width of one horizon sector: the horizon has 36 values from north,
     * one every 10° (design spec §4).
     */
    private const int SECTOR_STEP_DEG = 10;

    private const int FULL_CIRCLE_DEG = 360;

    /**
     * Prefix of the building id of a cached eMapa building without an
     * Overture pair.
     */
    private const string EMAPA_ID_PREFIX = 'emapa:';

    /**
     * Neighbours within the radius, one hit per building and sector it
     * reaches, sorted by sector, then distance, then building id.
     *
     * Left out are the Overture building $excludeOvertureId, every building
     * that contains the roof point, and every building whose eMapa id
     * (its pair, or itself for a cached eMapa building) is $excludeEmapaId.
     * A hit's distance is measured to the part of the building inside the
     * sector and is always above zero.
     *
     * @param  float  $radiusM  search radius in metres (parameter `neighbor_radius`)
     * @return list<SectorHit>
     *
     * @throws InvalidArgumentException when the point is not finite or the radius is not a positive finite number
     */
    public function scan(float $lat, float $lng, float $radiusM, ?string $excludeOvertureId, ?int $excludeEmapaId): array
    {
        if (! is_finite($radiusM) || $radiusM <= 0.0) {
            throw new InvalidArgumentException('The neighbour search radius must be a positive finite number of metres.');
        }

        $point = Geo::point($lat, $lng)->getValue(DB::connection()->getQueryGrammar());

        $sql = <<<SQL
            WITH params AS (
                SELECT
                    {$point} AS p,
                    CAST(? AS double precision) AS radius_m,
                    CAST(? AS text) AS exclude_overture_id,
                    CAST(? AS bigint) AS exclude_emapa_id,
                    CAST(? AS text) AS emapa_id_prefix,
                    CAST(? AS integer) AS sector_step_deg,
                    CAST(? AS integer) AS full_circle_deg
            ), area AS (
                SELECT
                    params.*,
                    ST_Envelope(ST_Buffer(p::geography, radius_m)::geometry) AS search_box
                FROM params
            ), candidates AS (
                SELECT
                    b.id AS building_id,
                    b.geom,
                    b.height AS height_m,
                    b.num_floors,
                    ST_PointOnSurface(b.geom) AS pos,
                    pair.id AS emapa_id,
                    pair.height_m AS emapa_height_m
                FROM area
                JOIN buildings b
                    ON b.geom && area.search_box
                    AND ST_DWithin(b.geom::geography, area.p::geography, area.radius_m)
                LEFT JOIN LATERAL (
                    SELECT e.id, e.height_m
                    FROM buildings_emapa e
                    WHERE ST_Contains(e.geom, ST_PointOnSurface(b.geom))
                    ORDER BY e.id
                    LIMIT 1
                ) AS pair ON true
                WHERE (b.id = area.exclude_overture_id) IS NOT TRUE

                UNION ALL

                SELECT
                    area.emapa_id_prefix || e.id,
                    repaired.geom,
                    NULL,
                    NULL,
                    ST_PointOnSurface(repaired.geom),
                    e.id,
                    e.height_m
                FROM area
                JOIN buildings_emapa e
                    ON e.geom && area.search_box
                    AND ST_DWithin(e.geom::geography, area.p::geography, area.radius_m)
                CROSS JOIN LATERAL (
                    SELECT ST_CollectionExtract(ST_MakeValid(e.geom), 3) AS geom
                ) AS repaired
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM buildings b
                    WHERE b.geom && e.geom
                        AND ST_Contains(e.geom, ST_PointOnSurface(b.geom))
                )
            ), neighbours AS (
                SELECT candidates.*
                FROM candidates
                CROSS JOIN area
                WHERE NOT ST_Intersects(candidates.geom, area.p)
                    AND (candidates.emapa_id = area.exclude_emapa_id) IS NOT TRUE
            ), sectors AS (
                SELECT
                    direction_deg,
                    ST_MakePolygon(ST_MakeLine(ARRAY[
                        p,
                        ST_Project(p::geography, radius_m, radians((direction_deg - sector_step_deg / 2 + full_circle_deg) % full_circle_deg))::geometry,
                        ST_Project(p::geography, radius_m, radians((direction_deg + full_circle_deg) % full_circle_deg))::geometry,
                        ST_Project(p::geography, radius_m, radians((direction_deg + sector_step_deg / 2 + full_circle_deg) % full_circle_deg))::geometry,
                        p
                    ])) AS wedge
                FROM area
                CROSS JOIN generate_series(0, full_circle_deg - sector_step_deg, sector_step_deg) AS direction_deg
            ), hits AS (
                SELECT
                    sectors.direction_deg,
                    neighbours.*,
                    ST_Distance(area.p::geography, ST_Intersection(neighbours.geom, sectors.wedge)::geography) AS distance_m
                FROM neighbours
                JOIN sectors ON ST_Intersects(neighbours.geom, sectors.wedge)
                CROSS JOIN area
            )
            SELECT
                direction_deg,
                building_id,
                distance_m,
                height_m,
                num_floors,
                ST_Y(pos) AS point_lat,
                ST_X(pos) AS point_lng,
                emapa_id,
                emapa_height_m
            FROM hits
            WHERE distance_m > 0
            ORDER BY direction_deg, distance_m, building_id COLLATE "C"
            SQL;

        /** @var list<Row> $rows */
        $rows = DB::select($sql, [
            $radiusM,
            $excludeOvertureId,
            $excludeEmapaId,
            self::EMAPA_ID_PREFIX,
            self::SECTOR_STEP_DEG,
            self::FULL_CIRCLE_DEG,
        ]);

        return array_map($this->hit(...), $rows);
    }

    /**
     * Whether neighbours can be known at the point: it lies in the
     * buildings import area (App\Support\ImportBbox, read on every call) and
     * the Overture import has rows. Cached eMapa rows are no coverage, since
     * they hold only buildings that were clicked.
     */
    public function hasBuildingData(float $lat, float $lng): bool
    {
        return ImportBbox::contains($lat, $lng) && DB::table('buildings')->exists();
    }

    /**
     * Numbers arrive as PHP numbers or as their PostgreSQL text; `real`
     * heights are cast from that text, so 32 stays exactly 32.0.
     *
     * @param  Row  $row
     */
    private function hit(object $row): SectorHit
    {
        return new SectorHit(
            directionDeg: (int) $row->direction_deg,
            buildingId: $row->building_id,
            distanceM: (float) $row->distance_m,
            heightM: $row->height_m === null ? null : (float) $row->height_m,
            numFloors: $row->num_floors === null ? null : (int) $row->num_floors,
            pointLat: (float) $row->point_lat,
            pointLng: (float) $row->point_lng,
            emapaId: $row->emapa_id === null ? null : (int) $row->emapa_id,
            emapaHeightM: $row->emapa_height_m === null ? null : (float) $row->emapa_height_m,
        );
    }
}
