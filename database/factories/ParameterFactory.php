<?php

namespace Database\Factories;

use App\Models\Parameter;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A confirmed network tariff (EUR/kWh without VAT) with its primary source, open-ended from 2026.
 *
 * @extends Factory<Parameter>
 */
class ParameterFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'key' => 'tariff_'.fake()->unique()->lexify('????????'),
            'valid_from' => '2026-01-01',
            'value' => fake()->randomFloat(6, 0.005, 0.06),
            'unit' => 'EUR/kWh',
            'valid_to' => null,
            'source_label' => 'REGAGEN, CEDIS privremene cijene 2026',
            'source_url' => 'https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf',
            'source_date' => null,
            'needs_source' => false,
            'note' => null,
        ];
    }
}
