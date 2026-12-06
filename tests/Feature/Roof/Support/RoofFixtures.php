<?php

namespace Tests\Feature\Roof\Support;

use App\Services\Roof\SectorHit;
use App\Support\Geo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Test helpers of the roof-geometry stream: outlines given in metres around
 * a point as GeoJSON in 4326 (`[lng, lat]`), rows in `buildings` and
 * `buildings_emapa`, and the showcase roof 2090/144 from
 * docs/design/data/real-data.json.
 *
 * @phpstan-type Position array{0: float, 1: float}
 * @phpstan-type Polygon array{type: 'Polygon', coordinates: list<list<Position>>}
 */
final class RoofFixtures
{
    /**
     * A horizon has 36 values from north, one every 10° (design spec §4).
     */
    private const int HORIZON_DIRECTIONS = 36;

    /**
     * docs/design/data/real-data.json, decoded. The path does not go through
     * the application, because Pest evaluates datasets (which use the
     * showcase outline) before the application is created.
     *
     * @return array<string, mixed>
     */
    public static function realData(): array
    {
        /** @var array<string, mixed> $data */
        $data = json_decode(
            (string) file_get_contents(dirname(__DIR__, 4).'/docs/design/data/real-data.json'),
            associative: true,
            flags: JSON_THROW_ON_ERROR,
        );

        return $data;
    }

    /**
     * Outline of the showcase roof 2090/144 (`roof.outline_lonlat`) as a
     * GeoJSON Polygon.
     *
     * @return Polygon
     */
    public static function showcasePolygon(): array
    {
        /** @var array{roof: array{outline_lonlat: list<array{0: float|int, 1: float|int}>}} $data */
        $data = self::realData();

        $ring = array_map(
            fn (array $position): array => [(float) $position[0], (float) $position[1]],
            $data['roof']['outline_lonlat'],
        );

        return ['type' => 'Polygon', 'coordinates' => [$ring]];
    }

    /**
     * PVGIS terrain horizon of the showcase roof
     * (`horizon.terrain_36_from_north_cw`): 36 values from north, clockwise.
     *
     * @return list<float>
     */
    public static function terrain36(): array
    {
        /** @var array{horizon: array{terrain_36_from_north_cw: list<float|int>}} $data */
        $data = self::realData();

        return array_map(fn (float|int $value): float => (float) $value, $data['horizon']['terrain_36_from_north_cw']);
    }

    /**
     * Buildings horizon with 0.0 in every direction except the given ones,
     * e.g. `[9 => 19.0]` for 19.0° due east.
     *
     * @param  array<int, float>  $values  angles by direction index (0 = north, 9 = east, 18 = south, 27 = west)
     * @return list<float>
     */
    public static function buildingsHorizon(array $values): array
    {
        $horizon = array_fill(0, self::HORIZON_DIRECTIONS, 0.0);

        foreach ($values as $index => $value) {
            if (! array_key_exists($index, $horizon)) {
                throw new InvalidArgumentException("A horizon has no direction index {$index}.");
            }

            $horizon[$index] = $value;
        }

        return $horizon;
    }

    /**
     * Point eastM metres east and northM metres north of the given point,
     * as `[lng, lat]`. Metres per degree at the latitude φ of the point:
     * latitude 111132.92 − 559.82·cos 2φ + 1.175·cos 4φ,
     * longitude 111412.84·cos φ − 93.5·cos 3φ.
     *
     * @return array{0: float, 1: float}
     */
    public static function offset(float $lat, float $lng, float $eastM, float $northM): array
    {
        $phi = deg2rad($lat);
        $metresPerDegreeLat = 111132.92 - 559.82 * cos(2 * $phi) + 1.175 * cos(4 * $phi);
        $metresPerDegreeLng = 111412.84 * cos($phi) - 93.5 * cos(3 * $phi);

        return [$lng + $eastM / $metresPerDegreeLng, $lat + $northM / $metresPerDegreeLat];
    }

    /**
     * Rectangle centred on the point. The long side runs along
     * (sin b, cos b) (east, north), the short side along (cos b, −sin b).
     * The ring is closed and counter-clockwise; corners 0 and 2 are opposite.
     *
     * @return Polygon
     */
    public static function rectangle(float $lat, float $lng, float $lengthM, float $widthM, float $longSideBearingDeg): array
    {
        $bearing = deg2rad($longSideBearingDeg);
        $long = [sin($bearing) * $lengthM / 2, cos($bearing) * $lengthM / 2];
        $short = [cos($bearing) * $widthM / 2, -sin($bearing) * $widthM / 2];

        $corner = fn (int $alongLong, int $alongShort): array => self::offset(
            $lat,
            $lng,
            $alongLong * $long[0] + $alongShort * $short[0],
            $alongLong * $long[1] + $alongShort * $short[1],
        );

        $first = $corner(-1, -1);

        return ['type' => 'Polygon', 'coordinates' => [[$first, $corner(-1, 1), $corner(1, 1), $corner(1, -1), $first]]];
    }

    /**
     * Square with north and east sides, sizeM metres wide, centred
     * distanceM metres from the point in the compass direction bearingDeg.
     *
     * @return Polygon
     */
    public static function squareAt(float $lat, float $lng, float $bearingDeg, float $distanceM, float $sizeM): array
    {
        $bearing = deg2rad($bearingDeg);
        [$centreLng, $centreLat] = self::offset($lat, $lng, sin($bearing) * $distanceM, cos($bearing) * $distanceM);

        return self::rectangle($centreLat, $centreLng, $sizeM, $sizeM, 0.0);
    }

    /**
     * Overture building row in `buildings`.
     *
     * @param  array<string, mixed>  $polygon  GeoJSON Polygon or MultiPolygon in 4326
     * @return string the building id
     */
    public static function insertOverture(array $polygon, ?float $height = null, ?int $numFloors = null, ?string $id = null): string
    {
        $id ??= 'test-'.Str::uuid();

        DB::table('buildings')->insert([
            'id' => $id,
            'geom' => Geo::multi(Geo::fromGeoJson($polygon)),
            'height' => $height,
            'num_floors' => $numFloors,
            'imported_at' => now(),
        ]);

        return $id;
    }

    /**
     * Cached eMapa building row in `buildings_emapa`.
     *
     * @param  array<string, mixed>  $polygon  GeoJSON Polygon or MultiPolygon in 4326
     */
    public static function insertEmapa(int $id, array $polygon, ?float $heightM): void
    {
        DB::table('buildings_emapa')->insert([
            'id' => $id,
            'parcel_no' => '2090/145',
            'cadastral_municipality' => 'Podgorica III',
            'municipality' => 'Podgorica',
            'area_m2' => 100,
            'height_m' => $heightM,
            'geom' => Geo::multi(Geo::fromGeoJson($polygon)),
            'fetched_at' => now(),
        ]);
    }

    /**
     * Neighbour hit in one sector. The point depends only on the id, like
     * ST_PointOnSurface of the same building.
     */
    public static function sectorHit(int $dir, string $id, float $dist, ?float $h = null, ?int $floors = null, ?int $emapaId = null, ?float $emapaH = null): SectorHit
    {
        return new SectorHit(
            directionDeg: $dir,
            buildingId: $id,
            distanceM: $dist,
            heightM: $h,
            numFloors: $floors,
            pointLat: 42.44 + (crc32($id) % 1000) / 1e6,
            pointLng: 19.26,
            emapaId: $emapaId,
            emapaHeightM: $emapaH,
        );
    }
}
