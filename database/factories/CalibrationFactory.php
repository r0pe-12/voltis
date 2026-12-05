<?php

namespace Database\Factories;

use App\Models\Calibration;
use App\Models\Roof;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A calibration of a roof from 14–30 days of entered production.
 *
 * @extends Factory<Calibration>
 */
class CalibrationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'roof_id' => Roof::factory(),
            'k' => fake()->randomFloat(2, 0.6, 1.1),
            'window_days' => fake()->numberBetween(14, 30),
            'deviation_before_pct' => fake()->randomFloat(1, 5, 25),
            'deviation_after_pct' => fake()->randomFloat(1, 0.5, 5),
            'computed_at' => now(),
        ];
    }
}
