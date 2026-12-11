<?php

namespace App\Http\Requests\Roofs;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Body of POST /api/roofs (roof.request.json): the assessment to save as a
 * roof. The roof is built from the stored assessment, never from numbers the
 * browser sends.
 */
final class StoreRoofRequest extends FormRequest
{
    /**
     * Signed-in users only (route middleware); the roof becomes theirs.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * `uuid` runs before `exists`, so a malformed id never reaches the uuid
     * column of PostgreSQL.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'assessment_id' => ['bail', 'required', 'uuid', 'exists:assessments,id'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'assessment_id' => 'procjena',
        ];
    }
}
