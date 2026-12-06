<?php

namespace App\Services\Series;

/**
 * A saved roof that the hourly fetch computes, already within the bounds
 * pv-engine accepts (RoofIn in pv-engine/pv_engine/schemas.py). `lat`/`lng`
 * are the centroid of the outline (4326), the aspect is in the PVGIS
 * convention (0 = south) and the horizon has 36 elevations from north,
 * clockwise.
 */
final readonly class TrackedRoof
{
    /**
     * @param  list<float>  $horizon  36 elevations in degrees from north, clockwise, every 10°
     */
    public function __construct(
        public int $id,
        public string $cell,
        public float $lat,
        public float $lng,
        public float $tiltDeg,
        public float $aspectDeg,
        public float $kwp,
        public array $horizon,
    ) {}

    /**
     * The roof in the wire format of pv-engine `POST /simulate` (a roof of
     * SimulateRequest::$roofs): the id as a string, the longitude as `lon`.
     *
     * @return array{id: string, cell: string, lat: float, lon: float, tilt: float, aspect: float, kwp: float, gamma_pdc: float, loss: float, horizon: list<float>}
     */
    public function toEngineRoof(float $gammaPdc, float $loss): array
    {
        return [
            'id' => (string) $this->id,
            'cell' => $this->cell,
            'lat' => $this->lat,
            'lon' => $this->lng,
            'tilt' => $this->tiltDeg,
            'aspect' => $this->aspectDeg,
            'kwp' => $this->kwp,
            'gamma_pdc' => $gammaPdc,
            'loss' => $loss,
            'horizon' => $this->horizon,
        ];
    }
}
