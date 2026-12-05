<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * The area the buildings import covers: config('voltis.import_bbox'), one or
 * more "xmin,ymin,xmax,ymax" boxes (longitude, latitude) separated by ";".
 */
class ImportBbox
{
    /**
     * @return list<array{xmin: float, ymin: float, xmax: float, ymax: float}>
     *
     * @throws InvalidArgumentException when the setting is empty or a box is not exactly four numbers
     */
    public static function boxes(): array
    {
        $setting = trim((string) config('voltis.import_bbox'));

        if ($setting === '') {
            throw new InvalidArgumentException('The import box (IMPORT_BBOX) is empty.');
        }

        return array_map(self::parseBox(...), explode(';', $setting));
    }

    /**
     * Whether the point lies in at least one box (edges included); false when
     * the setting is empty or malformed.
     */
    public static function contains(float $lat, float $lng): bool
    {
        try {
            $boxes = self::boxes();
        } catch (InvalidArgumentException) {
            return false;
        }

        foreach ($boxes as $box) {
            if ($lng >= $box['xmin'] && $lng <= $box['xmax'] && $lat >= $box['ymin'] && $lat <= $box['ymax']) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array{xmin: float, ymin: float, xmax: float, ymax: float}
     */
    private static function parseBox(string $box): array
    {
        $numbers = array_map(trim(...), explode(',', $box));

        if (count($numbers) !== 4 || array_filter($numbers, fn (string $number): bool => ! is_numeric($number)) !== []) {
            throw new InvalidArgumentException("Invalid import box [{$box}]; expected \"xmin,ymin,xmax,ymax\".");
        }

        [$xmin, $ymin, $xmax, $ymax] = array_map(floatval(...), $numbers);

        return ['xmin' => $xmin, 'ymin' => $ymin, 'xmax' => $xmax, 'ymax' => $ymax];
    }
}
