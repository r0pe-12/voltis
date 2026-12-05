<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Horizon profiles as 36 elevation angles in degrees, one every 10°
 * clockwise from north (index 0 = north, 9 = east, 18 = south, 27 = west).
 */
class Horizon
{
    private const DIRECTIONS = 36;

    private const STEP_DEG = 10.0;

    /**
     * Turn a PVGIS printhorizon profile into 36 directions from north.
     *
     * PVGIS gives a point every 7.5° with A in the aspect convention
     * (0 = south, -90 = east), so A = -180 and A = 180 are both north: points
     * that land on the same compass direction are averaged, and the profile
     * is interpolated linearly around the whole circle (periodic at 360°).
     *
     * @param  array<array-key, mixed>  $profile  `outputs.horizon_profile` (a list of `{A, H_hor}`) or the whole decoded printhorizon response
     * @return list<float>
     */
    public static function fromPvgisProfile(array $profile): array
    {
        $points = self::compassPoints($profile['outputs']['horizon_profile'] ?? $profile);

        $last = $points[count($points) - 1];
        $circle = [[$last[0] - 360.0, $last[1]], ...$points, [$points[0][0] + 360.0, $points[0][1]]];

        $horizon = [];

        for ($index = 0; $index < self::DIRECTIONS; $index++) {
            $direction = $index * self::STEP_DEG;

            $upper = 1;

            while ($circle[$upper][0] < $direction) {
                $upper++;
            }

            [$fromDirection, $fromHeight] = $circle[$upper - 1];
            [$toDirection, $toHeight] = $circle[$upper];

            $height = $toDirection === $direction
                ? $toHeight
                : $fromHeight + ($toHeight - $fromHeight) * ($direction - $fromDirection) / ($toDirection - $fromDirection);

            $horizon[] = round($height, 1) + 0.0;
        }

        return $horizon;
    }

    /**
     * The higher of terrain and buildings in every direction; terrain alone
     * when the buildings horizon is not known.
     *
     * @param  array<array-key, float|int>  $terrain
     * @param  array<array-key, float|int>|null  $buildings
     * @return list<float>
     */
    public static function combine(array $terrain, ?array $buildings): array
    {
        $terrain = self::directions($terrain, 'terrain');

        if ($buildings === null) {
            return $terrain;
        }

        $buildings = self::directions($buildings, 'buildings');

        return array_map(
            fn (float $terrainAngle, float $buildingsAngle): float => max($terrainAngle, $buildingsAngle),
            $terrain,
            $buildings,
        );
    }

    /**
     * Stable fingerprint of a horizon: sha1 of the JSON of its values
     * rounded to one decimal (-0.0 counts as 0.0, so equal horizons hash
     * the same).
     *
     * @param  array<array-key, float|int>  $horizon
     */
    public static function hash(array $horizon): string
    {
        $rounded = array_map(fn (float|int $angle): float => round((float) $angle, 1) + 0.0, array_values($horizon));

        return sha1(json_encode($rounded, JSON_THROW_ON_ERROR));
    }

    /**
     * @return non-empty-list<array{0: float, 1: float}> [compass direction, height], sorted by direction
     */
    private static function compassPoints(mixed $profile): array
    {
        if (! is_array($profile) || $profile === []) {
            throw new InvalidArgumentException('The PVGIS horizon profile is empty.');
        }

        $heightsByDirection = [];

        foreach ($profile as $point) {
            if (! is_array($point) || ! is_numeric($point['A'] ?? null) || ! is_numeric($point['H_hor'] ?? null)) {
                throw new InvalidArgumentException('Every PVGIS horizon point needs a numeric A and H_hor.');
            }

            $direction = fmod(round(Aspect::toCompass((float) $point['A']), 6), 360.0);
            $heightsByDirection[(string) $direction][] = (float) $point['H_hor'];
        }

        $points = [];

        foreach ($heightsByDirection as $direction => $heights) {
            $points[] = [(float) $direction, array_sum($heights) / count($heights)];
        }

        usort($points, fn (array $a, array $b): int => $a[0] <=> $b[0]);

        return $points;
    }

    /**
     * @param  array<array-key, float|int>  $angles
     * @return list<float>
     */
    private static function directions(array $angles, string $name): array
    {
        if (count($angles) !== self::DIRECTIONS) {
            throw new InvalidArgumentException("The {$name} horizon needs ".self::DIRECTIONS.' values, '.count($angles).' given.');
        }

        return array_map(fn (float|int $angle): float => (float) $angle, array_values($angles));
    }
}
