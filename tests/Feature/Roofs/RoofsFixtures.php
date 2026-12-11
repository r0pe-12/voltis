<?php

namespace Tests\Feature\Roofs;

use App\Models\Assessment;
use App\Models\Roof;
use App\Models\User;
use App\Services\SavedRoofs\RoofFromAssessment;
use App\Support\Geo;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Shared data of the roof tests: roof 2090/144 from docs/design/data/real-data.json,
 * an assessment of it in the column shapes of the pvgis-assess plan and direct
 * inserts of the map layers (buildings, eMapa parcels and buildings, addresses).
 */
final class RoofsFixtures
{
    /**
     * The middle of roof 2090/144, where its assessment was made.
     */
    public const float ROOF_LAT = 42.43226;

    public const float ROOF_LNG = 19.27724;

    /**
     * docs/design/data/real-data.json, decoded.
     *
     * @return array<string, mixed>
     */
    public static function realData(): array
    {
        /** @var array<string, mixed> $data */
        $data = File::json(base_path('docs/design/data/real-data.json'), JSON_THROW_ON_ERROR);

        return $data;
    }

    /**
     * The outline of roof 2090/144 (`roof.outline_lonlat`) as a GeoJSON polygon.
     *
     * @return array{type: 'Polygon', coordinates: list<list<array{float, float}>>}
     */
    public static function outline(): array
    {
        /** @var list<array{float, float}> $ring */
        $ring = data_get(self::realData(), 'roof.outline_lonlat');

        return ['type' => 'Polygon', 'coordinates' => [$ring]];
    }

    /**
     * A square of 0.001° (about 9,000 m², larger than the roof) with its lower
     * left corner at 19.26 / 42.44, away from roof 2090/144.
     *
     * @return array{type: 'Polygon', coordinates: list<list<array{float, float}>>}
     */
    public static function squareAwayFromTheRoof(): array
    {
        return ['type' => 'Polygon', 'coordinates' => [[
            [19.26, 42.44], [19.261, 42.44], [19.261, 42.441], [19.26, 42.441], [19.26, 42.44],
        ]]];
    }

    /**
     * The terrain horizon of roof 2090/144: 36 elevations from north, clockwise.
     *
     * @return list<float>
     */
    public static function terrain(): array
    {
        /** @var list<float> $terrain */
        $terrain = data_get(self::realData(), 'horizon.terrain_36_from_north_cw');

        return $terrain;
    }

    /**
     * Stores an assessment of roof 2090/144 where the user gave tilt and aspect
     * (30°, 54°). `$changes` are dot keys applied last (`'inputs.polygon' => null`).
     *
     * @param  array<string, mixed>  $changes
     */
    public static function assessment(array $changes = [], ?Roof $roof = null): Assessment
    {
        $realData = self::realData();
        $attributes = Assessment::factory()->raw(['roof_id' => $roof?->id]);

        $attributes['inputs'] = [
            'building_id' => null,
            'emapa_building_id' => null,
            'polygon' => self::outline(),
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
        data_set($attributes, 'roof_geometry.tilt_deg', ['value' => 30.0, 'src' => 'user']);
        data_set($attributes, 'roof_geometry.aspect_deg', ['value' => 54.0, 'src' => 'user']);
        $attributes['horizon'] = ['terrain' => self::terrain(), 'buildings' => null, 'combined' => self::terrain()];
        $attributes['kwp'] = 3.9;
        $attributes['tilt_deg'] = 30;
        $attributes['aspect_deg'] = 54;
        $attributes['lat'] = self::ROOF_LAT;
        $attributes['lng'] = self::ROOF_LNG;
        $attributes['kwh_year'] = 4994;
        $attributes['kwh_month'] = data_get($realData, 'pvgis.kwh_month');
        $attributes['specific_yield'] = 1280.4;
        $attributes['in_montenegro'] = true;
        $attributes['fetched_at'] = CarbonImmutable::parse('2026-12-04T09:45:49Z');

        foreach ($changes as $key => $value) {
            data_set($attributes, $key, $value);
        }

        return Assessment::factory()->create($attributes);
    }

    /**
     * A roof of the user saved from the assessment (by default a new
     * assessment()) the way POST /api/roofs saves it. Saving starts
     * FetchHourlySeries, so the caller fakes the queue.
     */
    public static function roofFromAssessment(User $user, ?Assessment $assessment = null): Roof
    {
        return app(RoofFromAssessment::class)->save($user, ($assessment ?? self::assessment())->id)->roof;
    }

    /**
     * An Overture building.
     *
     * @param  array<string, mixed>  $geometry  GeoJSON polygon or multipolygon in longitude/latitude
     */
    public static function insertBuilding(string $id, array $geometry): void
    {
        DB::table('buildings')->insert([
            'id' => $id,
            'geom' => Geo::multi(Geo::fromGeoJson($geometry)),
            'imported_at' => now(),
        ]);
    }

    /**
     * An eMapa cadastre parcel.
     *
     * @param  array<string, mixed>  $geometry  GeoJSON polygon or multipolygon in longitude/latitude
     */
    public static function insertParcel(int $id, string $parcelNo, string $municipality, array $geometry): void
    {
        DB::table('parcels')->insert([
            'id' => $id,
            'parcel_no' => $parcelNo,
            'cadastral_municipality' => 'Podgorica III',
            'municipality' => $municipality,
            'geom' => Geo::multi(Geo::fromGeoJson($geometry)),
            'fetched_at' => now(),
        ]);
    }

    /**
     * An eMapa cadastre building on parcel 2090/144.
     *
     * @param  array<string, mixed>  $geometry  GeoJSON polygon or multipolygon in longitude/latitude
     */
    public static function insertEmapaBuilding(int $id, array $geometry): void
    {
        DB::table('buildings_emapa')->insert([
            'id' => $id,
            'parcel_no' => '2090/144',
            'cadastral_municipality' => 'Podgorica III',
            'municipality' => 'Podgorica',
            'area_m2' => 159.93,
            'geom' => Geo::multi(Geo::fromGeoJson($geometry)),
            'fetched_at' => now(),
        ]);
    }

    /**
     * An address of the own geocoding index.
     */
    public static function insertAddress(string $label, string $settlement, string $street, ?string $houseNo, float $lat, float $lng): void
    {
        DB::table('addresses')->insert([
            'label' => $label,
            'settlement' => $settlement,
            'street' => $street,
            'house_no' => $houseNo,
            'lat' => $lat,
            'lng' => $lng,
            'point' => Geo::point($lat, $lng),
            'source' => 'emapa',
            'fetched_at' => now(),
        ]);
    }
}
