<?php

namespace Database\Factories;

use App\Models\ActualProduction;
use App\Models\Roof;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Energy a roof produced on one past day of the last year. Each row made steps one day
 * further back and the steps wrap after 365 days, so any 365 consecutive rows have
 * different days and the rows of one roof keep a unique (roof_id, day) without sharing
 * Faker's unique pool with other factories.
 *
 * @extends Factory<ActualProduction>
 */
class ActualProductionFactory extends Factory
{
    /**
     * Rows this factory has made in the current process.
     */
    private static int $rowsMade = 0;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'roof_id' => Roof::factory(),
            'day' => today()->subDays(1 + self::$rowsMade++ % 365)->toDateString(),
            'kwh' => fake()->randomFloat(2, 3, 22),
            'source' => fake()->randomElement(['manual', 'csv', 'inverter']),
        ];
    }
}
