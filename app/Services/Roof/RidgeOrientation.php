<?php

namespace App\Services\Roof;

use App\Support\Aspect;
use InvalidArgumentException;

/**
 * Which slope of a pitched roof faces closer to south, from the compass
 * bearing of its ridge (0 = north, clockwise). Results are never -0.0.
 */
final class RidgeOrientation
{
    /**
     * Decimals kept when clearing binary representation noise from a
     * reduced bearing: far finer than any real bearing, far coarser than the
     * noise of a bearing within thousands of turns.
     */
    private const NOISE_DECIMALS = 9;

    /**
     * Ridge bearing reduced to 0 ≤ bearing < 180 (a ridge has no direction:
     * 280° is the same ridge as 100°). Rounded to 0.1° before the final
     * reduction, so 179.96 becomes 180.0 and then 0.0.
     *
     * fmod is exact, so the first reduction keeps the input's representation
     * error, which now sits next to a small remainder: 270.45 reduces to
     * 90.44999999999999, which would round down to 90.4 while 90.45 rounds
     * up to 90.5. Rounding to NOISE_DECIMALS first restores the decimal the
     * input stood for, so bearings 180° apart always give the same ridge.
     */
    public static function normalizeRidge(float $bearingDeg): float
    {
        self::assertFinite($bearingDeg);

        $reduced = round(self::reduce($bearingDeg, 180.0), self::NOISE_DECIMALS);

        return self::reduce(round($reduced, 1), 180.0);
    }

    /**
     * Compass bearing of the slope closer to compass 180 (south), out of
     * ridge + 90 and ridge + 270. When both are equally far from south
     * (a north-south ridge) the east slope wins: the smaller compass, 90.
     */
    public static function slopeCompass(float $ridgeBearingDeg): float
    {
        self::assertFinite($ridgeBearingDeg);

        $first = self::reduce($ridgeBearingDeg + 90.0, 360.0);
        $second = self::reduce($ridgeBearingDeg + 270.0, 360.0);

        $firstDistance = abs($first - 180.0);
        $secondDistance = abs($second - 180.0);

        if ($firstDistance === $secondDistance) {
            return min($first, $second);
        }

        return $firstDistance < $secondDistance ? $first : $second;
    }

    /**
     * Aspect of the chosen slope in the PVGIS convention, in whole degrees
     * between -90 (east) and 90 (west).
     */
    public static function aspectFromRidge(float $ridgeBearingDeg): float
    {
        $aspect = Aspect::fromCompass(self::slopeCompass(self::normalizeRidge($ridgeBearingDeg)));

        return round($aspect) + 0.0;
    }

    /**
     * Value reduced to 0 ≤ value < modulus. fmod keeps the sign of a
     * negative dividend, so the modulus is added only then: adding it to a
     * positive remainder would lose precision (179.9 + 180 is not exact).
     * A tiny negative remainder can round up to the modulus itself, which
     * is 0. Adding 0.0 clears -0.0.
     */
    private static function reduce(float $value, float $modulus): float
    {
        $reduced = fmod($value, $modulus);

        if ($reduced < 0.0) {
            $reduced += $modulus;
        }

        return $reduced >= $modulus ? 0.0 : $reduced + 0.0;
    }

    private static function assertFinite(float $bearingDeg): void
    {
        if (! is_finite($bearingDeg)) {
            throw new InvalidArgumentException("Bearing must be a finite number, got {$bearingDeg}.");
        }
    }
}
