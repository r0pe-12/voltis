<?php

namespace App\Services\Series;

use App\Models\Roof;
use App\Support\GridCell;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;

/**
 * The roofs the hourly fetch computes. One roof that pv-engine rejects would
 * make it reject the whole request (422), so every roof outside the bounds of
 * RoofIn (pv-engine/pv_engine/schemas.py) is skipped and logged as
 * `series.roof_skipped` with its reason. A roof without a stored horizon is
 * skipped as well: a flat horizon would be a made-up value (SPEC §0.3), and so
 * is a roof whose grid cell GridCell::center() cannot read, because the
 * weather fetch reads the centre of every cell and would throw for all roofs.
 */
class TrackedRoofRepository
{
    private const int HORIZON_DIRECTIONS = 36;

    /**
     * Every valid roof, ordered by id, read in one query; `lat`/`lng` are the
     * centroid of `geom`.
     *
     * @return Collection<int, TrackedRoof>
     */
    public function tracked(): Collection
    {
        $roofs = Roof::query()
            ->select(['id', 'grid_cell', 'tilt_deg', 'aspect_deg', 'kwp', 'horizon_json'])
            ->selectRaw('ST_Y(ST_Centroid(geom)) as lat, ST_X(ST_Centroid(geom)) as lng')
            ->orderBy('id')
            ->get();

        $tracked = [];

        foreach ($roofs as $roof) {
            $roofOrReason = $this->track($roof);

            if (is_string($roofOrReason)) {
                Log::warning('series.roof_skipped', ['roof_id' => $roof->id, 'reason' => $roofOrReason]);

                continue;
            }

            $tracked[] = $roofOrReason;
        }

        return collect($tracked);
    }

    /**
     * The roof as the fetch tracks it, or why it is skipped.
     *
     * @return TrackedRoof|'horizon_missing'|'horizon_invalid'|'kwp_invalid'|'tilt_invalid'|'aspect_invalid'|'geometry_empty'|'grid_cell_invalid'
     */
    private function track(Roof $roof): TrackedRoof|string
    {
        $storedHorizon = $roof->getAttribute('horizon_json');

        if ($storedHorizon === null) {
            return 'horizon_missing';
        }

        $horizon = $this->horizon($storedHorizon);

        if ($horizon === null) {
            return 'horizon_invalid';
        }

        if (! ($roof->kwp > 0) || ! is_finite($roof->kwp)) {
            return 'kwp_invalid';
        }

        // Written so that NaN, which fails every comparison, is out of range too.
        if (! ($roof->tilt_deg >= 0 && $roof->tilt_deg <= 90)) {
            return 'tilt_invalid';
        }

        if (! ($roof->aspect_deg >= -180 && $roof->aspect_deg <= 180)) {
            return 'aspect_invalid';
        }

        // The centroid of an empty outline is NULL.
        $lat = $roof->getAttribute('lat');
        $lng = $roof->getAttribute('lng');

        if (! is_numeric($lat) || ! is_numeric($lng)) {
            return 'geometry_empty';
        }

        try {
            GridCell::center($roof->grid_cell);
        } catch (InvalidArgumentException) {
            return 'grid_cell_invalid';
        }

        return new TrackedRoof(
            id: $roof->id,
            cell: $roof->grid_cell,
            lat: (float) $lat,
            lng: (float) $lng,
            tiltDeg: $roof->tilt_deg,
            aspectDeg: $roof->aspect_deg,
            kwp: $roof->kwp,
            horizon: $horizon,
        );
    }

    /**
     * The stored horizon as 36 floats, or null unless it is a list of exactly
     * 36 finite numbers.
     *
     * @return list<float>|null
     */
    private function horizon(mixed $stored): ?array
    {
        if (! is_array($stored) || ! array_is_list($stored) || count($stored) !== self::HORIZON_DIRECTIONS) {
            return null;
        }

        $horizon = [];

        foreach ($stored as $elevation) {
            if (! (is_int($elevation) || is_float($elevation)) || ! is_finite($elevation)) {
                return null;
            }

            $horizon[] = (float) $elevation;
        }

        return $horizon;
    }
}
