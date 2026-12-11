<?php

namespace App\Http\Requests\Packs;

use App\Services\Packs\PackStep;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Body of PATCH /api/packs/{pack}: statuses and dates of known steps only.
 * Every other key the browser sends (personal data included) is ignored,
 * because the controller reads validated() only.
 */
final class UpdatePackRequest extends FormRequest
{
    /**
     * Signed-in users only (route middleware); the record is looked up
     * through its owner.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $steps = implode(',', PackStep::keys());

        return [
            'step_status' => ['sometimes', 'array:'.$steps],
            'step_status.*' => ['in:todo,done'],
            'dates' => ['sometimes', 'array:'.$steps],
            'dates.*' => ['nullable', 'date_format:Y-m-d'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'step_status.array' => 'Nepoznat korak paketa.',
            'dates.array' => 'Nepoznat korak paketa.',
            'step_status.*.in' => 'Stanje koraka može biti samo todo ili done.',
            'dates.*.date_format' => 'Datum mora biti u obliku GGGG-MM-DD.',
        ];
    }
}
