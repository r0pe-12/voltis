<?php

namespace App\Services\Sources\PvEngine;

use App\Contracts\Data\WeatherHour;
use App\Exceptions\MissingParameter;
use App\Support\Parameters;
use Carbon\CarbonInterface;

/**
 * The wire format of pv-engine (design spec §6.4, pv-engine/pv_engine/schemas.py):
 * moments, weather hours and model parameters the way pv-engine reads them.
 */
final class PvEngineWire
{
    /**
     * A moment in UTC as `Y-m-d\TH:i:s\Z`. Minutes and seconds are kept (a
     * PVGIS TMY `ts` is not on the full hour). The series code keys its hours
     * by the same string.
     */
    public static function timestamp(CarbonInterface $ts): string
    {
        return $ts->toImmutable()->utc()->format('Y-m-d\TH:i:s\Z');
    }

    /**
     * @param  list<WeatherHour>  $hours
     * @return list<array{ts: string, ghi: float, dni: float, dhi: float, temp: float, wind: float}>
     */
    public static function weatherHours(array $hours): array
    {
        return array_map(fn (WeatherHour $hour): array => [
            'ts' => self::timestamp($hour->ts),
            'ghi' => $hour->ghi,
            'dni' => $hour->dni,
            'dhi' => $hour->dhi,
            'temp' => $hour->tempC,
            'wind' => $hour->windMs,
        ], $hours);
    }

    /**
     * The value of a parameter valid today.
     *
     * @throws MissingParameter when the key has no valid row or its value is null
     */
    public static function parameter(Parameters $parameters, string $key): float
    {
        return $parameters->get($key)->value ?? throw new MissingParameter($key);
    }

    /**
     * The model parameters of pv-engine; it has no constants of its own.
     *
     * @return array{albedo: float, faiman_u0: float, faiman_u1: float}
     *
     * @throws MissingParameter
     */
    public static function model(Parameters $parameters): array
    {
        return [
            'albedo' => self::parameter($parameters, 'albedo'),
            'faiman_u0' => self::parameter($parameters, 'faiman_u0'),
            'faiman_u1' => self::parameter($parameters, 'faiman_u1'),
        ];
    }
}
