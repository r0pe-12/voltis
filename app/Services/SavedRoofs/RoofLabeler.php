<?php

namespace App\Services\SavedRoofs;

use Illuminate\Support\Facades\DB;

/**
 * Names a new roof after what lies under a point of it: the eMapa parcel that
 * contains the point, else the eMapa building that contains it, else the
 * nearest address within ADDRESS_RADIUS_M, else "Krov {n}".
 */
final class RoofLabeler
{
    /**
     * How far an address may lie from the roof and still name it. A display
     * rule, not a tariff or physical factor, so it is not a parameter.
     */
    public const int ADDRESS_RADIUS_M = 50;

    /**
     * Half the side, in degrees, of the box around the point that an address
     * must lie in before its distance is measured, so the lookup can use the
     * spatial index on addresses.point. ADDRESS_RADIUS_M is about 0.00061° of
     * longitude and 0.00045° of latitude at 42.4° N (at most 0.00062° in the
     * north of Montenegro), so the box never cuts the radius.
     */
    private const float ADDRESS_BOX_DEG = 0.001;

    /**
     * The point in 4326 (as App\Support\Geo::point writes it), bound as longitude, latitude.
     */
    private const string POINT = 'ST_SetSRID(ST_MakePoint(?, ?), 4326)';

    /**
     * @param  int  $roofNumber  how many roofs the user has with this one
     */
    public function label(float $lat, float $lng, int $roofNumber): string
    {
        return $this->parcelLabel('parcels', $lat, $lng)
            ?? $this->parcelLabel('buildings_emapa', $lat, $lng)
            ?? $this->addressLabel($lat, $lng)
            ?? "Krov {$roofNumber}";
    }

    /**
     * "Parcela {parcel_no}, {municipality}" of the parcel or eMapa building
     * (both carry the parcel fields) that contains the point.
     *
     * @param  'parcels'|'buildings_emapa'  $table
     */
    private function parcelLabel(string $table, float $lat, float $lng): ?string
    {
        $row = DB::table($table)
            ->select(['parcel_no', 'municipality'])
            ->whereRaw('ST_Contains(geom, '.self::POINT.')', [$lng, $lat])
            ->orderBy('id')
            ->first();

        return $row === null ? null : "Parcela {$row->parcel_no}, {$row->municipality}";
    }

    /**
     * "{street} {house_no}, {settlement}" of the nearest address within the
     * radius; without a house number "{street}, {settlement}", and a street
     * named like its settlement is not repeated ("{street} {house_no}"). The
     * box filter only narrows the rows by index; the radius is geodesic.
     */
    private function addressLabel(float $lat, float $lng): ?string
    {
        $row = DB::table('addresses')
            ->select(['street', 'house_no', 'settlement'])
            ->whereRaw('point && ST_Expand('.self::POINT.', ?)', [$lng, $lat, self::ADDRESS_BOX_DEG])
            ->whereRaw('ST_DWithin(point::geography, '.self::POINT.'::geography, ?)', [$lng, $lat, self::ADDRESS_RADIUS_M])
            ->orderByRaw('ST_Distance(point::geography, '.self::POINT.'::geography)', [$lng, $lat])
            ->orderBy('id')
            ->first();

        if ($row === null) {
            return null;
        }

        $street = filled($row->house_no) ? "{$row->street} {$row->house_no}" : (string) $row->street;

        return $row->street === $row->settlement ? $street : "{$street}, {$row->settlement}";
    }
}
