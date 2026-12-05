<?php

namespace App\Contracts\Data;

/**
 * The input of pv-engine `POST /validate` (design spec §6.4): one roof, a
 * PVGIS typical meteorological year and the PVGIS yearly yield to compare
 * with.
 */
final readonly class ValidateRequest
{
    /**
     * @param  array{id: string, cell: string, lat: float, lon: float, tilt: float, aspect: float, kwp: float, gamma_pdc: float, loss: float, horizon: list<float>}  $roof
     * @param  list<WeatherHour>  $tmy
     * @param  array{albedo: float, faiman_u0: float, faiman_u1: float}  $model
     */
    public function __construct(
        public array $roof,
        public array $tmy,
        public float $pvgisKwhYear,
        public array $model,
    ) {}
}
