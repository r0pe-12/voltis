<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Weather grid cells of config('voltis.grid_cell_deg') degrees. A cell is
 * named by its centre, "lat_lng" with four decimals (e.g. "42.4375_19.2875").
 */
class GridCell
{
    /**
     * Name of the cell that contains the point. A point on the lower (south
     * or west) edge of a cell belongs to that cell.
     */
    public static function forPoint(float $lat, float $lng): string
    {
        $size = (float) config('voltis.grid_cell_deg');

        return sprintf('%.4F_%.4F', self::centreOf($lat, $size), self::centreOf($lng, $size));
    }

    /**
     * @return array{lat: float, lng: float}
     */
    public static function center(string $cell): array
    {
        $parts = explode('_', $cell);

        if (count($parts) !== 2 || ! is_numeric($parts[0]) || ! is_numeric($parts[1])) {
            throw new InvalidArgumentException("Invalid grid cell [{$cell}]; expected \"lat_lng\".");
        }

        return ['lat' => (float) $parts[0], 'lng' => (float) $parts[1]];
    }

    /**
     * The quotient is rounded before flooring because a coordinate on a cell
     * edge divides to just below a whole number in floating point
     * (42.425 / 0.025 = 1696.9999999999998), which would put it one cell lower.
     */
    private static function centreOf(float $coordinate, float $size): float
    {
        $index = floor(round($coordinate / $size, 9));

        return ($index + 0.5) * $size;
    }
}
