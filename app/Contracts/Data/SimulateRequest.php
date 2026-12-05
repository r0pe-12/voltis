<?php

namespace App\Contracts\Data;

/**
 * The body of pv-engine `POST /simulate` (design spec §6.4): roofs, the
 * weather hours of their grid cells and the model parameters. Aspects are in
 * the PVGIS convention, horizons have 36 elevations from north, clockwise,
 * and `ts` is the end of the hour in UTC.
 */
final readonly class SimulateRequest
{
    /**
     * @param  list<array{id: string, cell: string, lat: float, lon: float, tilt: float, aspect: float, kwp: float, gamma_pdc: float, loss: float, horizon: list<float>}>  $roofs
     * @param  array<string, list<array{ts: string, ghi: float, dni: float, dhi: float, temp: float, wind: float}>>  $series  grid cell ⇒ its weather hours
     * @param  array{albedo: float, faiman_u0: float, faiman_u1: float}  $model
     */
    public function __construct(
        public array $roofs,
        public array $series,
        public array $model,
    ) {}
}
