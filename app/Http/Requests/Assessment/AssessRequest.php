<?php

namespace App\Http\Requests\Assessment;

use App\Contracts\Data\AssessInput;
use App\Services\Assessment\AssessInputData;
use App\Services\Assessment\AssessmentMessages;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Body of POST /api/assess. A roof comes as a drawn `polygon`, an Overture
 * `building_id` or an eMapa `emapa_building_id`; `polygon` may go with
 * either id (a part of that building). Every error of the outline, from its
 * own rules or from a part of it, is one T3 error on `polygon`.
 */
class AssessRequest extends FormRequest
{
    /**
     * The most rings of a sent Polygon (`polygon.coordinates`).
     */
    public const int MAX_OUTLINE_RINGS = 50;

    /**
     * The most points of one ring of a sent Polygon (`polygon.coordinates.*`).
     */
    public const int MAX_RING_POINTS = 1000;

    private const string OUTLINE = 'polygon';

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'building_id' => ['nullable', 'string', 'exists:buildings,id'],
            'emapa_building_id' => ['nullable', 'integer', 'exists:buildings_emapa,id'],
            'polygon' => ['nullable', 'required_without_all:building_id,emapa_building_id', 'array:type,coordinates'],
            'polygon.type' => ['required_with:polygon', 'in:Polygon,MultiPolygon'],
            'polygon.coordinates' => ['required_with:polygon', 'array', 'min:1', 'max:'.self::MAX_OUTLINE_RINGS],
            'polygon.coordinates.*' => ['array', 'max:'.self::MAX_RING_POINTS],
            'roof_type' => ['required', 'in:flat,mono,gable'],
            'tilt_deg' => ['nullable', 'numeric', 'between:0,90'],
            'aspect_deg' => ['nullable', 'numeric', 'between:-180,180'],
            'consumption' => ['required', 'array:kind,value,values'],
            'consumption.kind' => ['required', 'in:kwh_year,bill_monthly_eur,kwh_monthly'],
            'consumption.value' => ['nullable', 'required_if:consumption.kind,kwh_year,bill_monthly_eur', 'numeric', 'gt:0'],
            'consumption.values' => ['nullable', 'required_if:consumption.kind,kwh_monthly', 'array', 'size:12'],
            'consumption.values.*' => ['required', 'numeric', 'min:0'],
            'connection_kw' => ['required', 'numeric', 'decimal:0,2', 'gt:0'],
            'phases' => ['required', 'integer', 'in:1,3'],
            'has_discount' => ['required', 'boolean'],
            'building_type' => ['required', 'in:house,apartment_building,other'],
            'overrides' => ['nullable', 'array:kwp,price_per_kwp,usable_factor,panel_wp_per_m2'],
            'overrides.kwp' => ['nullable', 'numeric', 'gt:0'],
            'overrides.price_per_kwp' => ['nullable', 'numeric', 'gt:0'],
            'overrides.panel_wp_per_m2' => ['nullable', 'numeric', 'gt:0'],
            'overrides.usable_factor' => ['nullable', 'numeric', 'gt:0', 'lte:1'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return AssessmentMessages::ATTRIBUTES;
    }

    /**
     * Folds the errors of the outline and its parts into one T3 error on
     * `polygon`.
     *
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $errors = $validator->errors();
            $outlineKeys = array_filter(
                $errors->keys(),
                fn (string $key): bool => $key === self::OUTLINE || str_starts_with($key, self::OUTLINE.'.'),
            );

            if ($outlineKeys === []) {
                return;
            }

            foreach ($outlineKeys as $key) {
                $errors->forget($key);
            }

            $errors->add(self::OUTLINE, AssessmentMessages::INVALID_OUTLINE);
        }];
    }

    public function toAssessInput(): AssessInput
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        return AssessInputData::fromArray($validated);
    }
}
