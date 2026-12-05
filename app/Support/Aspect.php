<?php

namespace App\Support;

/**
 * Roof aspect in the PVGIS convention: 0 = south, -90 = east, 90 = west,
 * ±180 = north. The compass bearing is 0 = north, clockwise.
 */
class Aspect
{
    /**
     * Compass bearing the aspect faces, 0 ≤ bearing < 360. Never -0.0
     * (fmod keeps the sign of a negative dividend; adding 0.0 clears it).
     */
    public static function toCompass(float $aspect): float
    {
        $compass = fmod($aspect + 180.0, 360.0);

        if ($compass < 0.0) {
            $compass += 360.0;
        }

        return $compass >= 360.0 ? 0.0 : $compass + 0.0;
    }

    /**
     * Aspect of a compass bearing, -180 < aspect ≤ 180 (north is 180).
     * Never -0.0.
     */
    public static function fromCompass(float $compass): float
    {
        $aspect = fmod($compass - 180.0, 360.0);

        if ($aspect <= -180.0) {
            return $aspect + 360.0;
        }

        if ($aspect > 180.0) {
            return $aspect - 360.0;
        }

        return $aspect + 0.0;
    }

    /**
     * Side of the world the aspect faces, in sectors of 45° around south,
     * southwest, west and so on.
     */
    public static function label(float $aspect): string
    {
        $sector = (int) round(self::fromCompass(self::toCompass($aspect)) / 45.0);

        return match ($sector) {
            0 => 'jug',
            1 => 'jugozapad',
            2 => 'zapad',
            3 => 'sjeverozapad',
            -1 => 'jugoistok',
            -2 => 'istok',
            -3 => 'sjeveroistok',
            default => 'sjever',
        };
    }
}
