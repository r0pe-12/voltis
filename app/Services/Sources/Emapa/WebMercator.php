<?php

namespace App\Services\Sources\Emapa;

/**
 * Converts GeoJSON from Web Mercator metres (EPSG:3857, the per-click eMapa
 * answer) to WGS-84 longitude/latitude (EPSG:4326).
 */
final class WebMercator
{
    /**
     * The sphere radius in metres from the definition of EPSG:3857, not a parameter.
     */
    private const float RADIUS_M = 6378137.0;

    private const int PRECISION = 7;

    /**
     * The same geometry type with every [x, y] turned into [lon, lat] with 7
     * decimals, at any depth of coordinates (Polygon, MultiPolygon…).
     *
     * @param  array{type: string, coordinates: array<mixed>}  $geometry
     * @return array{type: string, coordinates: array<mixed>}
     */
    public static function toWgs84(array $geometry): array
    {
        return ['type' => $geometry['type'], 'coordinates' => self::convert($geometry['coordinates'])];
    }

    /**
     * @param  array<mixed>  $coordinates  a position [x, y] or a list of deeper coordinates
     * @return array<mixed>
     */
    private static function convert(array $coordinates): array
    {
        if (is_array($coordinates[0] ?? [])) {
            return array_map(fn (array $part): array => self::convert($part), $coordinates);
        }

        [$x, $y] = $coordinates;

        return [
            round($x / self::RADIUS_M * 180 / M_PI, self::PRECISION),
            round((2 * atan(exp($y / self::RADIUS_M)) - M_PI / 2) * 180 / M_PI, self::PRECISION),
        ];
    }
}
