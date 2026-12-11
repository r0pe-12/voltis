<?php

namespace App\Services\Buildings;

use App\Contracts\Data\BuildingAt;
use App\Support\Sourced;
use App\Support\Sources;

/**
 * The JSON body of GET /api/buildings/at (`BuildingAtResponse`): the fields
 * of the building's source, null where that source does not know them, every
 * number with the key of its source, and those sources.
 *
 * The area of an eMapa building is the cadastral one (emapa); the area of an
 * Overture building is our calculation (voltis). The height comes from the
 * building's source; floors and roof direction exist only in Overture.
 *
 * @phpstan-type SourcedNumber array{value: mixed, unit?: string, src: string}
 * @phpstan-type Payload array{source: string, building_id: string|null, emapa_id: int|null, building_class: string|null, geometry: array<string, mixed>, area_m2: SourcedNumber|null, height_m: SourcedNumber|null, num_floors: SourcedNumber|null, roof_shape: string|null, roof_code: string|null, roof_direction_deg: SourcedNumber|null, parcel: array{id: int|null, parcel_no: string, cadastral_municipality: string, municipality: string}|null, sources: array<string, array{label: string, url: ?string, date: ?string, needs_source: bool}>}
 */
final class BuildingAtPayload
{
    /**
     * @return Payload
     */
    public static function from(BuildingAt $building): array
    {
        $areaM2 = self::sourced($building->areaM2, $building->source === 'emapa' ? 'emapa' : 'voltis', 'm²');
        $heightM = self::sourced($building->heightM, $building->source, 'm');
        $numFloors = self::sourced($building->numFloors, 'overture');
        $roofDirectionDeg = self::sourced($building->roofDirectionDeg, 'overture', '°');

        $srcKeys = [$building->source];

        foreach ([$areaM2, $heightM, $numFloors, $roofDirectionDeg] as $sourced) {
            if ($sourced !== null) {
                $srcKeys[] = $sourced['src'];
            }
        }

        return [
            'source' => $building->source,
            'building_id' => $building->buildingId,
            'emapa_id' => $building->emapaId,
            'building_class' => $building->buildingClass,
            'geometry' => $building->geometry,
            'area_m2' => $areaM2,
            'height_m' => $heightM,
            'num_floors' => $numFloors,
            'roof_shape' => $building->roofShape,
            'roof_code' => $building->roofCode,
            'roof_direction_deg' => $roofDirectionDeg,
            'parcel' => $building->parcel,
            'sources' => Sources::collect($srcKeys),
        ];
    }

    /**
     * The value with its source, or null when the value is unknown.
     *
     * @return SourcedNumber|null
     */
    private static function sourced(int|float|null $value, string $src, ?string $unit = null): ?array
    {
        return $value === null ? null : Sourced::of($value, $src, $unit);
    }
}
