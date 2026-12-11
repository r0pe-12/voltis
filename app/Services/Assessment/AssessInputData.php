<?php

namespace App\Services\Assessment;

use App\Contracts\Data\AssessInput;
use App\Contracts\Data\Consumption;
use InvalidArgumentException;

/**
 * Turns an AssessRequest body (validated, or stored in `assessments.inputs`)
 * into an AssessInput and back. The array form is normalized, so the same
 * input always gives the same array: numbers are floats (`phases` is an int),
 * every key is present and the keys keep the order of the request body.
 *
 * @phpstan-type Overrides array{kwp: float|null, price_per_kwp: float|null, usable_factor: float|null, panel_wp_per_m2: float|null}
 * @phpstan-type AssessBody array{
 *     building_id: string|null,
 *     emapa_building_id: int|null,
 *     polygon: array<string, mixed>|null,
 *     roof_type: string,
 *     tilt_deg: float|null,
 *     aspect_deg: float|null,
 *     consumption: array{kind: string, value: float|null, values: list<float>|null},
 *     connection_kw: float,
 *     phases: int,
 *     has_discount: bool,
 *     building_type: string,
 *     overrides: Overrides,
 * }
 */
final class AssessInputData
{
    /**
     * The keys of `overrides`, in order.
     *
     * @var list<string>
     */
    private const array OVERRIDE_KEYS = ['kwp', 'price_per_kwp', 'usable_factor', 'panel_wp_per_m2'];

    /**
     * @param  array<string, mixed>  $data  a validated AssessRequest body or a stored `inputs` column; missing optional keys and missing `overrides` keys are null
     */
    public static function fromArray(array $data): AssessInput
    {
        /** @var array<string, mixed> $consumption */
        $consumption = $data['consumption'];
        $values = $consumption['values'] ?? null;

        return new AssessInput(
            buildingId: self::nullableString($data['building_id'] ?? null),
            emapaBuildingId: self::nullableInt($data['emapa_building_id'] ?? null),
            polygon: self::nullableArray($data['polygon'] ?? null),
            roofType: (string) $data['roof_type'],
            tiltDeg: self::nullableFloat($data['tilt_deg'] ?? null),
            aspectDeg: self::nullableFloat($data['aspect_deg'] ?? null),
            consumption: new Consumption(
                kind: (string) $consumption['kind'],
                value: self::nullableFloat($consumption['value'] ?? null),
                values: is_array($values) ? array_values(array_map(fn (mixed $value): float => (float) $value, $values)) : null,
            ),
            connectionKw: (float) $data['connection_kw'],
            phases: (int) $data['phases'],
            hasDiscount: (bool) $data['has_discount'],
            buildingType: (string) $data['building_type'],
            overrides: self::overrides($data['overrides'] ?? null),
        );
    }

    /**
     * The AssessRequest body of the input, the shape of `assessments.inputs`.
     *
     * @return AssessBody
     */
    public static function toArray(AssessInput $in): array
    {
        return [
            'building_id' => $in->buildingId,
            'emapa_building_id' => $in->emapaBuildingId,
            'polygon' => $in->polygon,
            'roof_type' => $in->roofType,
            'tilt_deg' => $in->tiltDeg,
            'aspect_deg' => $in->aspectDeg,
            'consumption' => [
                'kind' => $in->consumption->kind,
                'value' => $in->consumption->value,
                'values' => $in->consumption->values,
            ],
            'connection_kw' => $in->connectionKw,
            'phases' => $in->phases,
            'has_discount' => $in->hasDiscount,
            'building_type' => $in->buildingType,
            'overrides' => self::overrides($in->overrides),
        ];
    }

    /**
     * @return Overrides
     */
    private static function overrides(mixed $overrides): array
    {
        $given = is_array($overrides) ? $overrides : [];
        $normalized = [];

        foreach (self::OVERRIDE_KEYS as $key) {
            $normalized[$key] = self::nullableFloat($given[$key] ?? null);
        }

        /** @var Overrides $normalized */
        return $normalized;
    }

    private static function nullableFloat(mixed $value): ?float
    {
        return $value === null ? null : (float) $value;
    }

    private static function nullableInt(mixed $value): ?int
    {
        return $value === null ? null : (int) $value;
    }

    private static function nullableString(mixed $value): ?string
    {
        return $value === null ? null : (string) $value;
    }

    /**
     * @return array<string, mixed>|null
     *
     * @throws InvalidArgumentException when the value is neither null nor an array
     */
    private static function nullableArray(mixed $value): ?array
    {
        if ($value !== null && ! is_array($value)) {
            throw new InvalidArgumentException('The polygon must be a GeoJSON object or null.');
        }

        /** @var array<string, mixed>|null $value */
        return $value;
    }
}
