<?php

namespace App\Http\Requests\Monitoring;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Body of POST /api/roofs/{roof}/production: a `csv` or one `day` with its `kwh`.
 * Without `dry_run` the request only previews, so a client that forgets it
 * never writes.
 */
class ProductionRequest extends FormRequest
{
    /**
     * The longest accepted CSV, in characters.
     */
    public const int MAX_CSV_LENGTH = 65536;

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
            'dry_run' => ['boolean'],
            'csv' => ['required_without:day', 'prohibits:day,kwh', 'string', 'max:'.self::MAX_CSV_LENGTH],
            'day' => ['required_without:csv', 'date_format:Y-m-d'],
            'kwh' => ['required_with:day', 'numeric'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'day' => 'datum',
            'kwh' => 'proizvodnja',
            'csv' => 'CSV fajl',
            'dry_run' => 'pregled',
        ];
    }

    public function isDryRun(): bool
    {
        return $this->boolean('dry_run');
    }

    protected function prepareForValidation(): void
    {
        if (! $this->has('dry_run')) {
            $this->merge(['dry_run' => true]);
        }
    }
}
