<?php

namespace App\Http\Requests\Auth;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

/**
 * Body of POST /auth/magic-link: the email and, from "Sačuvaj i prati", the
 * assessment to save as a roof after sign-in.
 */
final class MagicLinkRequest extends FormRequest
{
    /**
     * Guests only (route middleware); anyone may ask for a link.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * One person writes the same address in different ways, so it is trimmed
     * and lowercased before validation.
     */
    protected function prepareForValidation(): void
    {
        $email = $this->input('email');

        if (is_string($email)) {
            $this->merge(['email' => Str::lower(trim($email))]);
        }
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email:rfc', 'max:254'],
            'assessment_id' => ['nullable', 'uuid'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'email' => 'email adresa',
            'assessment_id' => 'procjena',
        ];
    }
}
