<?php

namespace App\Services\Buildings;

use App\Support\GridCell;
use App\Support\OrientationFactor;
use App\Support\Parameters;
use Generator;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Writes the Overture buildings as GeoJSONSeq for tippecanoe, which turns the
 * file into public/tiles/buildings.pmtiles (scripts/build_pmtiles.sh): one
 * {"type":"Feature","geometry":…,"properties":…} line per building with an
 * outline, the geometry being the stored multipolygon in 4326.
 *
 * Properties of a feature; one that is not known is left out, never 0:
 * - id: the Overture GERS id;
 * - render_height (m, one decimal) for the 3D extrusion: the height, else the
 *   floor count × floor_height, else assumed_building_height;
 * - height_known: whether the building has a height or a floor count;
 * - potential (kWh/kWp a year, whole number): the PVGIS optimum of the grid
 *   cell of the building's centroid × the orientation factor of its roof.
 *   A flat roof gets factor 1 (panels on racks facing south at the optimal
 *   tilt); any other roof the better slope of a gable whose ridge is the
 *   Overture roof_direction or, without one, the longer side of the oriented
 *   envelope of the outline. The factor is only worked out where the cell has
 *   an optimum, so missing orientation_yield_* rows do not stop the export
 *   while PVGIS is down.
 *
 * Use one instance per export run: CellOptimums remembers every PVGIS answer
 * and stops asking PVGIS once it is not implemented or keeps timing out.
 *
 * @phpstan-type TileBuilding array{id: string, geometry: string, height: ?float, num_floors: ?int, roof_shape: ?string, roof_direction: ?float, centroid_lat: float, centroid_lng: float, outline_ridge: ?float}
 * @phpstan-type TileProperties array{id: string, render_height?: float, height_known: bool, potential?: int}
 */
class BuildingTileExporter
{
    private const int PAGE_SIZE = 1000;

    private const int STORAGE_SRID = 4326;

    /**
     * UTM zone 34N, where the oriented envelope of an outline is measured.
     */
    private const int METRIC_SRID = 32634;

    private const string FLAT_ROOF = 'flat';

    private const int JSON_FLAGS = JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

    public function __construct(private OrientationFactor $orientation, private CellOptimums $optimums, private Parameters $parameters) {}

    /**
     * Writes the GeoJSONSeq file, replacing a file at the path.
     *
     * @throws RuntimeException when the file cannot be written
     */
    public function export(string $path): TileExportReport
    {
        $floorHeight = $this->parameters->value('floor_height');
        $assumedHeight = $this->parameters->value('assumed_building_height');

        // Silenced, so a failure reaches the false checks (here and at fwrite)
        // instead of Laravel turning the PHP warning into an ErrorException.
        $handle = @fopen($path, 'wb');

        if ($handle === false) {
            throw new RuntimeException("Cannot write the building tiles file [{$path}].");
        }

        $buildings = 0;
        $withPotential = 0;
        $withKnownHeight = 0;

        try {
            foreach ($this->buildings() as $building) {
                $properties = $this->properties($building, $floorHeight, $assumedHeight);

                if (@fwrite($handle, $this->featureLine($building, $properties)) === false) {
                    throw new RuntimeException("Cannot write the building tiles file [{$path}].");
                }

                $buildings++;
                $withPotential += array_key_exists('potential', $properties) ? 1 : 0;
                $withKnownHeight += $properties['height_known'] ? 1 : 0;
            }
        } finally {
            fclose($handle);
        }

        return new TileExportReport(
            buildings: $buildings,
            withPotential: $withPotential,
            withKnownHeight: $withKnownHeight,
            failedCells: $this->optimums->failedCells(),
        );
    }

    /**
     * Buildings with a non-empty outline in id order, read in pages. The ridge
     * of the outline comes from the same query: the oriented envelope in UTM
     * 34N, whose longer side of the first two (p1p2, p2p3) gives the ridge as
     * a true-north bearing, measured between its corners back in 4326 (not
     * along the UTM grid); null when the envelope is no polygon.
     *
     * @return Generator<int, TileBuilding>
     */
    private function buildings(): Generator
    {
        $rows = DB::table('buildings')
            ->select(['buildings.id', 'buildings.height', 'buildings.num_floors', 'buildings.roof_shape', 'buildings.roof_direction'])
            ->selectRaw('ST_AsGeoJSON(buildings.geom, 7) as geometry')
            ->selectRaw('ST_Y(envelope.centroid) as centroid_lat')
            ->selectRaw('ST_X(envelope.centroid) as centroid_lng')
            ->selectRaw(sprintf(
                'degrees(case when ST_Distance(corners.p1, corners.p2) >= ST_Distance(corners.p2, corners.p3)'
                .' then ST_Azimuth(ST_Transform(corners.p1, %1$d)::geography, ST_Transform(corners.p2, %1$d)::geography)'
                .' else ST_Azimuth(ST_Transform(corners.p2, %1$d)::geography, ST_Transform(corners.p3, %1$d)::geography)'
                .' end) as outline_azimuth',
                self::STORAGE_SRID,
            ))
            ->joinLateral(sprintf(
                'select ST_OrientedEnvelope(ST_Transform(buildings.geom, %d)) as env, ST_Centroid(buildings.geom) as centroid',
                self::METRIC_SRID,
            ), 'envelope')
            ->joinLateral("select case when GeometryType(envelope.env) = 'POLYGON' then ST_ExteriorRing(envelope.env) end as ring", 'outline')
            ->joinLateral('select ST_PointN(outline.ring, 1) as p1, ST_PointN(outline.ring, 2) as p2, ST_PointN(outline.ring, 3) as p3', 'corners')
            ->whereRaw('not ST_IsEmpty(buildings.geom)')
            ->lazyById(self::PAGE_SIZE, 'buildings.id', 'id');

        foreach ($rows as $row) {
            yield [
                'id' => (string) $row->id,
                'geometry' => (string) $row->geometry,
                'height' => $row->height === null ? null : (float) $row->height,
                'num_floors' => $row->num_floors === null ? null : (int) $row->num_floors,
                'roof_shape' => $row->roof_shape === null ? null : (string) $row->roof_shape,
                'roof_direction' => $row->roof_direction === null ? null : (float) $row->roof_direction,
                'centroid_lat' => (float) $row->centroid_lat,
                'centroid_lng' => (float) $row->centroid_lng,
                // The azimuth is 0 ≤ a < 360; a ridge has no direction.
                'outline_ridge' => $row->outline_azimuth === null ? null : fmod((float) $row->outline_azimuth, 180.0),
            ];
        }
    }

    /**
     * @param  TileBuilding  $building
     * @return TileProperties
     */
    private function properties(array $building, ?float $floorHeight, ?float $assumedHeight): array
    {
        $properties = ['id' => $building['id']];

        $renderHeight = $this->renderHeight($building, $floorHeight, $assumedHeight);

        if ($renderHeight !== null) {
            $properties['render_height'] = $renderHeight;
        }

        $properties['height_known'] = $building['height'] !== null || $building['num_floors'] !== null;

        $potential = $this->potential($building);

        if ($potential !== null) {
            $properties['potential'] = $potential;
        }

        return $properties;
    }

    /**
     * @param  TileBuilding  $building
     */
    private function renderHeight(array $building, ?float $floorHeight, ?float $assumedHeight): ?float
    {
        $height = match (true) {
            $building['height'] !== null => $building['height'],
            $building['num_floors'] !== null && $floorHeight !== null => $building['num_floors'] * $floorHeight,
            default => $assumedHeight,
        };

        return $height === null ? null : round($height, 1);
    }

    /**
     * @param  TileBuilding  $building
     */
    private function potential(array $building): ?int
    {
        $optimum = $this->optimums->forCell(GridCell::forPoint($building['centroid_lat'], $building['centroid_lng']));

        if ($optimum === null) {
            return null;
        }

        $factor = $this->factor($building);

        return $factor === null ? null : (int) round($optimum * $factor);
    }

    /**
     * @param  TileBuilding  $building
     */
    private function factor(array $building): ?float
    {
        if ($building['roof_shape'] === self::FLAT_ROOF) {
            return 1.0;
        }

        $ridge = $building['roof_direction'] === null
            ? $building['outline_ridge']
            : fmod($building['roof_direction'], 180.0);

        return $ridge === null ? null : $this->orientation->forRidge($ridge);
    }

    /**
     * The geometry is PostGIS GeoJSON already, so it goes into the line as is.
     *
     * @param  TileBuilding  $building
     * @param  TileProperties  $properties
     */
    private function featureLine(array $building, array $properties): string
    {
        return '{"type":"Feature","geometry":'.$building['geometry'].',"properties":'.json_encode($properties, self::JSON_FLAGS)."}\n";
    }
}
