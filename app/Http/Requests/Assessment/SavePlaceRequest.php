<?php

namespace App\Http\Requests\Assessment;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Body of POST /api/assessments/{assessment}/place, used by the pack UI
 * when eMapa refuses or has no feature under the centroid and the person
 * types in Opština, Katastarska opština i broj parcele themselves. Every
 * field is trimmed; blank strings count as missing.
 */
class SavePlaceRequest extends FormRequest
{
    public const int MAX_LENGTH = 200;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'parcel_no' => $this->trimmed('parcel_no'),
            'cadastral_municipality' => $this->trimmed('cadastral_municipality'),
            'municipality' => $this->trimmed('municipality'),
        ]);
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        $text = ['nullable', 'string', 'max:'.self::MAX_LENGTH];

        return [
            'parcel_no' => $text,
            'cadastral_municipality' => $text,
            'municipality' => $text,
        ];
    }

    private function trimmed(string $key): ?string
    {
        $value = $this->input($key);

        if (! is_string($value)) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed === '' ? null : $trimmed;
    }
}
