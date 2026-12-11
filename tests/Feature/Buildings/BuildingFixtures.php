<?php

namespace Tests\Feature\Buildings;

use App\Support\Geo;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Geometry and rows shared by the buildings-import tests: the outline of the
 * showcase roof 2090/144, GeoJSON polygons, Overture buildings and parameters.
 * Rings are [longitude, latitude] pairs in EPSG:4326.
 */
final class BuildingFixtures
{
    /**
     * Cache key of App\Support\Parameters; forgetting it makes a new row visible at once.
     */
    private const string PARAMETERS_CACHE_KEY = 'voltis.parameters';

    /**
     * Yields per orientation of the plan's decision 2 (SPEC §6.1), kWh/kWp.
     *
     * @var array<string, int>
     */
    private const array ORIENTATION_YIELDS = [
        'orientation_yield_optimum' => 1411,
        'orientation_yield_south_30' => 1402,
        'orientation_yield_southeast_30' => 1325,
        'orientation_yield_southwest_30' => 1314,
        'orientation_yield_east_30' => 1123,
        'orientation_yield_west_30' => 1109,
        'orientation_yield_north_30' => 767,
        'orientation_yield_flat_0' => 1185,
    ];

    /**
     * Closed outline of roof 2090/144 (eMapa building 173393): `roof.outline_lonlat`
     * from docs/design/data/real-data.json.
     *
     * @return list<array{float, float}>
     */
    public static function showcaseOutline(): array
    {
        /** @var array{roof: array{outline_lonlat: list<array{float, float}>}} $realData */
        $realData = File::json(base_path('docs/design/data/real-data.json'), JSON_THROW_ON_ERROR);

        return $realData['roof']['outline_lonlat'];
    }

    /**
     * GeoJSON Polygon with the ring as its only (outer) ring.
     *
     * @param  list<array{float, float}>  $ring
     * @return array{type: string, coordinates: list<list<array{float, float}>>}
     */
    public static function polygon(array $ring): array
    {
        return ['type' => 'Polygon', 'coordinates' => [$ring]];
    }

    /**
     * Closed GeoJSON Polygon of a longitude/latitude-aligned rectangle, counter-clockwise from its south-west corner.
     *
     * @return array{type: string, coordinates: list<list<array{float, float}>>}
     */
    public static function rectangle(float $west, float $south, float $east, float $north): array
    {
        return self::polygon([[$west, $south], [$east, $south], [$east, $north], [$west, $north], [$west, $south]]);
    }

    /**
     * Writes an Overture building; every attribute not given is null, the source is OpenStreetMap.
     *
     * @param  array<string, mixed>  $geometry  GeoJSON Polygon or MultiPolygon
     * @param  array{class?: ?string, height?: ?float, num_floors?: ?int, roof_shape?: ?string, roof_direction?: ?float, source?: ?string, imported_at?: mixed}  $attributes
     */
    public static function insertOverture(string $id, array $geometry, array $attributes = []): void
    {
        DB::table('buildings')->insert([
            'class' => null,
            'height' => null,
            'num_floors' => null,
            'roof_shape' => null,
            'roof_direction' => null,
            'source' => 'OpenStreetMap',
            'imported_at' => now(),
            ...$attributes,
            'id' => $id,
            'geom' => Geo::multi(Geo::fromGeoJson($geometry)),
        ]);
    }

    /**
     * Writes the parameter valid from 2026-01-01 (replacing a row of the key from that day).
     */
    public static function parameter(string $key, ?float $value, ?string $unit = null): void
    {
        DB::table('parameters')->upsert(
            [[
                'key' => $key,
                'valid_from' => '2026-01-01',
                'value' => $value,
                'unit' => $unit,
                'valid_to' => null,
                'source_label' => 'test',
                'source_url' => null,
                'source_date' => null,
                'needs_source' => false,
                'note' => null,
            ]],
            ['key', 'valid_from'],
            ['value', 'unit', 'valid_to', 'source_label', 'source_url', 'source_date', 'needs_source', 'note'],
        );

        Cache::forget(self::PARAMETERS_CACHE_KEY);
    }

    /**
     * Writes the eight orientation_yield_* parameters of the plan's decision 2.
     */
    public static function orientationParameters(): void
    {
        foreach (self::ORIENTATION_YIELDS as $key => $yield) {
            self::parameter($key, $yield, 'kWh/kWp');
        }
    }
}
