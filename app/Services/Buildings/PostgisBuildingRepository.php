<?php

namespace App\Services\Buildings;

use App\Contracts\BuildingRepository;
use App\Contracts\Data\BuildingAt;
use App\Contracts\Data\EmapaBuilding;
use App\Contracts\EmapaClient;
use App\Models\Building;
use App\Models\BuildingEmapa;
use App\Models\Parcel;
use App\Support\Geo;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Grammar;
use Illuminate\Support\Facades\DB;

/**
 * The building at a clicked point (design spec §5.3): the eMapa building,
 * stored lazily in buildings_emapa (with its parcel in parcels), else the
 * smallest Overture building that contains the point (then the smaller id),
 * else null.
 *
 * eMapa is asked only through EmapaClient and never about a point outside
 * montenegro_border; an empty border table means "unknown", so eMapa is asked.
 * The parcel is asked for only when eMapa returned a building. The geometry
 * of the answer is always a GeoJSON Polygon: the part of the building that
 * contains the point, else its largest part.
 */
class PostgisBuildingRepository implements BuildingRepository
{
    /**
     * Decimal places of the coordinates in the GeoJSON of the answer.
     */
    private const int GEOJSON_DECIMALS = 7;

    public function __construct(private EmapaClient $emapa) {}

    public function at(float $lat, float $lng, ?string $buildingId = null): ?BuildingAt
    {
        $tilePoint = $buildingId === null ? null : $this->pointIn($buildingId, Geo::point($lat, $lng));

        if ($tilePoint === null) {
            $buildingId = null;
        } else {
            [$lat, $lng] = $tilePoint;
        }

        $point = Geo::point($lat, $lng);

        if ($this->mayBeInMontenegro($point)) {
            $building = $this->emapa->buildingAt($lat, $lng);

            if ($building !== null) {
                return $this->fromEmapa($building, $lat, $lng, $point);
            }
        }

        return $this->fromOverture($point, $buildingId);
    }

    /**
     * The point itself when it lies in the Overture building, else a point on
     * its surface; null when there is no such building.
     *
     * @return array{0: float, 1: float}|null
     */
    private function pointIn(string $buildingId, Expression $point): ?array
    {
        $inside = sprintf(
            'CASE WHEN ST_Contains(geom, %1$s) THEN %1$s ELSE ST_PointOnSurface(geom) END',
            $this->sql($point),
        );

        $found = DB::table('buildings')
            ->where('id', $buildingId)
            ->select([
                $this->raw(sprintf('ST_Y(%s) as lat', $inside)),
                $this->raw(sprintf('ST_X(%s) as lng', $inside)),
            ])
            ->first();

        return $found === null ? null : [(float) $found->lat, (float) $found->lng];
    }

    /**
     * False only when the border is known and the point lies outside it.
     */
    private function mayBeInMontenegro(Expression $point): bool
    {
        $inside = DB::table('montenegro_border')
            ->select($this->raw(sprintf('bool_or(ST_Contains(geom, %s)) as inside', $this->sql($point))))
            ->value('inside');

        return $inside !== false;
    }

    private function fromEmapa(EmapaBuilding $building, float $lat, float $lng, Expression $point): BuildingAt
    {
        BuildingEmapa::query()->upsert([[
            'id' => $building->id,
            'parcel_no' => $building->parcelNo,
            'cadastral_municipality' => $building->cadastralMunicipality,
            'municipality' => $building->municipality,
            'area_m2' => $building->areaM2,
            'height_m' => $building->heightM,
            'roof_code' => $building->roofCode,
            'geom' => Geo::multi(Geo::fromGeoJson($building->geometry)),
            'fetched_at' => now(),
        ]], ['id'], ['parcel_no', 'cadastral_municipality', 'municipality', 'area_m2', 'height_m', 'roof_code', 'geom', 'fetched_at']);

        $parcel = $this->emapa->parcelAt($lat, $lng);

        if ($parcel !== null) {
            Parcel::query()->upsert([[
                'id' => $parcel->id,
                'parcel_no' => $parcel->parcelNo,
                'cadastral_municipality' => $parcel->cadastralMunicipality,
                'municipality' => $parcel->municipality,
                'geom' => Geo::multi(Geo::fromGeoJson($parcel->geometry)),
                'fetched_at' => now(),
            ]], ['id'], ['parcel_no', 'cadastral_municipality', 'municipality', 'geom', 'fetched_at']);
        }

        return new BuildingAt(
            source: 'emapa',
            geometry: $this->part('buildings_emapa', $building->id, $point)['geometry'],
            areaM2: $building->areaM2,
            heightM: $building->heightM,
            numFloors: null,
            roofShape: null,
            roofCode: $building->roofCode,
            roofDirectionDeg: null,
            parcel: $parcel === null
                ? [
                    'id' => null,
                    'parcel_no' => $building->parcelNo,
                    'cadastral_municipality' => $building->cadastralMunicipality,
                    'municipality' => $building->municipality,
                ]
                : [
                    'id' => $parcel->id,
                    'parcel_no' => $parcel->parcelNo,
                    'cadastral_municipality' => $parcel->cadastralMunicipality,
                    'municipality' => $parcel->municipality,
                ],
            buildingId: null,
            emapaId: $building->id,
            buildingClass: null,
        );
    }

    private function fromOverture(Expression $point, ?string $buildingId): ?BuildingAt
    {
        $building = Building::query()
            ->select(['id', 'class', 'height', 'num_floors', 'roof_shape', 'roof_direction'])
            ->whereRaw($this->raw(sprintf('ST_Contains(geom, %s)', $this->sql($point))))
            ->when($buildingId !== null, fn ($query) => $query->where('id', $buildingId))
            ->orderByRaw('ST_Area(geom)')
            ->orderBy('id')
            ->first();

        if ($building === null) {
            return null;
        }

        $part = $this->part('buildings', $building->id, $point);

        return new BuildingAt(
            source: 'overture',
            geometry: $part['geometry'],
            areaM2: $part['area_m2'],
            heightM: $building->height,
            numFloors: $building->num_floors,
            roofShape: $building->roof_shape,
            roofCode: null,
            roofDirectionDeg: $building->roof_direction,
            parcel: null,
            buildingId: $building->id,
            emapaId: null,
            buildingClass: $building->class,
        );
    }

    /**
     * The polygon of the stored building (one of its ST_Dump parts) that
     * contains the point, else its largest one: GeoJSON with seven decimals
     * and its area in square metres (UTM zone 34N).
     *
     * @param  'buildings'|'buildings_emapa'  $table
     * @return array{geometry: array<string, mixed>, area_m2: float}
     */
    private function part(string $table, int|string $id, Expression $point): array
    {
        $part = DB::table($table)
            ->crossJoin($this->raw(sprintf('ST_Dump(%s) as part', DB::getQueryGrammar()->wrap($table.'.geom'))))
            ->where($table.'.id', $id)
            ->select([
                $this->raw(sprintf('ST_AsGeoJSON(part.geom, %d) as geometry', self::GEOJSON_DECIMALS)),
                $this->raw(sprintf('%s as area_m2', $this->sql(Geo::areaM2('part.geom')))),
            ])
            ->orderBy($this->raw(sprintf('ST_Contains(part.geom, %s)', $this->sql($point))), 'desc')
            ->orderByRaw('ST_Area(part.geom) desc')
            ->orderBy('part.path')
            ->firstOrFail();

        /** @var array<string, mixed> $geometry */
        $geometry = json_decode($part->geometry, true, flags: JSON_THROW_ON_ERROR);

        return ['geometry' => $geometry, 'area_m2' => (float) $part->area_m2];
    }

    private function sql(Expression $expression): string
    {
        return (string) $expression->getValue(DB::getQueryGrammar());
    }

    /**
     * SQL built only from Geo expressions (whose values Geo escapes),
     * identifiers quoted by the grammar and integer constants. Like Geo, the
     * expression implements the contract itself because the query builder's
     * Expression class takes only literal strings.
     */
    private function raw(string $sql): Expression
    {
        return new class($sql) implements Expression
        {
            public function __construct(private readonly string $sql) {}

            public function getValue(Grammar $grammar): string
            {
                return $this->sql;
            }
        };
    }
}
