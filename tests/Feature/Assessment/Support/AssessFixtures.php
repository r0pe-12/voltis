<?php

namespace Tests\Feature\Assessment\Support;

use App\Contracts\Data\AssessInput;
use App\Services\Assessment\AssessInputData;
use App\Support\Geo;
use App\Support\Parameters;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Test data of the pvgis-assess stream: the showcase roof 2090/144 from
 * docs/design/data/real-data.json, assessment requests around it, rows in
 * `buildings`, `buildings_emapa` and `parcels`, and parameter changes.
 * Nothing here goes through the application before it is created, so the
 * pure helpers also work in datasets.
 *
 * @phpstan-type Position array{0: float, 1: float}
 * @phpstan-type Polygon array{type: 'Polygon', coordinates: list<list<Position>>}
 */
final class AssessFixtures
{
    /**
     * Monthly production of the showcase roof at 3.9 kWp in kWh, January first
     * (real-data.json → pvgis.kwh_month).
     *
     * @var list<float>
     */
    public const array SHOWCASE_KWH_MONTH = [246.0, 273.0, 409.0, 468.0, 533.0, 569.0, 620.0, 578.0, 460.0, 374.0, 244.0, 219.0];

    /**
     * Metres per degree of latitude, and of longitude at the equator.
     */
    private const float METRES_PER_DEGREE = 111_320.0;

    /**
     * The date from which setParameter() writes its row (the seed convention).
     */
    private const string PARAMETER_VALID_FROM = '2026-01-01';

    /**
     * docs/design/data/real-data.json, decoded. The path does not go through
     * the application, because Pest evaluates datasets before the
     * application is created.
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
     * Outline of the showcase roof (`roof.outline_lonlat`) as a GeoJSON Polygon.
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
     * Body of an AssessRequest for the drawn showcase roof. `consumption`
     * and `overrides` take an array change one level deep (array_replace);
     * every other key, `polygon` included, is replaced whole.
     *
     * @param  array<string, mixed>  $changes
     * @return array<string, mixed>
     */
    public static function request(array $changes = []): array
    {
        $request = [
            'building_id' => null,
            'emapa_building_id' => null,
            'polygon' => self::showcasePolygon(),
            'roof_type' => 'gable',
            'tilt_deg' => 30,
            'aspect_deg' => 54,
            'consumption' => ['kind' => 'kwh_year', 'value' => 5000, 'values' => null],
            'connection_kw' => 11,
            'phases' => 3,
            'has_discount' => false,
            'building_type' => 'house',
            'overrides' => ['kwp' => null, 'price_per_kwp' => null, 'usable_factor' => null, 'panel_wp_per_m2' => null],
        ];

        foreach ($changes as $key => $value) {
            $request[$key] = in_array($key, ['consumption', 'overrides'], true) && is_array($value) && is_array($request[$key])
                ? array_replace($request[$key], $value)
                : $value;
        }

        return $request;
    }

    /**
     * Square with north–south and east–west sides, sizeM metres wide,
     * centred on the point; the ring is closed. One degree of latitude is
     * 111 320 m, one degree of longitude 111 320 · cos φ m.
     *
     * @return Polygon
     */
    public static function square(float $lat, float $lng, float $sizeM): array
    {
        $halfLat = $sizeM / 2 / self::METRES_PER_DEGREE;
        $halfLng = $sizeM / 2 / (self::METRES_PER_DEGREE * cos(deg2rad($lat)));

        $first = [$lng - $halfLng, $lat - $halfLat];

        return ['type' => 'Polygon', 'coordinates' => [[
            $first,
            [$lng + $halfLng, $lat - $halfLat],
            [$lng + $halfLng, $lat + $halfLat],
            [$lng - $halfLng, $lat + $halfLat],
            $first,
        ]]];
    }

    /**
     * The contract request resources/js/fixtures/assess.request.json
     * (eMapa building 173393 with its outline, no tilt and no aspect).
     *
     * @return array<string, mixed>
     */
    public static function contractRequest(): array
    {
        /** @var array<string, mixed> $request */
        $request = json_decode(
            (string) file_get_contents(dirname(__DIR__, 4).'/resources/js/fixtures/assess.request.json'),
            associative: true,
            flags: JSON_THROW_ON_ERROR,
        );

        return $request;
    }

    /**
     * @param  array<string, mixed>  $changes  as in request()
     */
    public static function input(array $changes = []): AssessInput
    {
        return AssessInputData::fromArray(self::request($changes));
    }

    /**
     * The cached eMapa building 173393 of the showcase roof.
     */
    public static function insertShowcaseEmapa(): void
    {
        DB::table('buildings_emapa')->insert([
            'id' => 173393,
            'parcel_no' => '2090/144',
            'cadastral_municipality' => 'Podgorica III',
            'municipality' => 'Podgorica',
            'area_m2' => 159.93,
            'height_m' => 12.0,
            'roof_code' => 'g',
            'geom' => Geo::multi(Geo::fromGeoJson(self::showcasePolygon())),
            'fetched_at' => now(),
        ]);
    }

    /**
     * An Overture building row.
     *
     * @param  array<string, mixed>  $polygon  GeoJSON Polygon or MultiPolygon in 4326
     */
    public static function insertOverture(string $id, array $polygon, ?float $height, ?int $numFloors, ?float $roofDirection): void
    {
        DB::table('buildings')->insert([
            'id' => $id,
            'geom' => Geo::multi(Geo::fromGeoJson($polygon)),
            'height' => $height,
            'num_floors' => $numFloors,
            'roof_direction' => $roofDirection,
            'imported_at' => now(),
        ]);
    }

    /**
     * The cached eMapa parcel 2090/144 under the showcase roof.
     */
    public static function insertShowcaseParcel(): void
    {
        DB::table('parcels')->insert([
            'id' => 5001,
            'parcel_no' => '2090/144',
            'cadastral_municipality' => 'Podgorica III',
            'municipality' => 'Podgorica',
            'geom' => Geo::multi(Geo::fromGeoJson(self::showcasePolygon())),
            'fetched_at' => now(),
        ]);
    }

    /**
     * Sets the row of the key valid from 2026-01-01 (a new row gets the
     * label "test"), then forgets the parameters cache and the Parameters
     * singleton. Fails when another row of the key would still win today.
     */
    public static function setParameter(string $key, ?float $value, bool $needsSource = false): void
    {
        $row = ['key' => $key, 'valid_from' => self::PARAMETER_VALID_FROM];
        $values = ['value' => $value, 'needs_source' => $needsSource];

        if (DB::table('parameters')->where($row)->exists()) {
            DB::table('parameters')->where($row)->update($values);
        } else {
            DB::table('parameters')->insert([...$row, ...$values, 'source_label' => 'test']);
        }

        Cache::forget('voltis.parameters');
        app()->forgetInstance(Parameters::class);

        if (app(Parameters::class)->get($key)->validFrom !== self::PARAMETER_VALID_FROM) {
            throw new LogicException("Another row of parameter [{$key}] is valid today, so the change would not show.");
        }
    }
}
