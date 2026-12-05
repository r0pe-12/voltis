<?php

namespace Database\Factories;

use App\Models\HourlySeries;
use App\Models\Roof;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * One past hour of the last year with forecast and satellite weather and the energy of a
 * roof. Each row made steps one hour further back and the steps wrap after 8760 hours,
 * so any 8760 consecutive rows have different hours and the rows of one roof keep a
 * unique (roof_id, ts) without sharing Faker's unique pool with other factories.
 *
 * @extends Factory<HourlySeries>
 */
class HourlySeriesFactory extends Factory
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
            'ts' => now()->startOfHour()->subHours(1 + self::$rowsMade++ % (24 * 365)),
            'ghi_f' => fake()->randomFloat(1, 0, 650),
            'dni_f' => fake()->randomFloat(1, 0, 800),
            'dhi_f' => fake()->randomFloat(1, 0, 250),
            'ghi_s' => fake()->randomFloat(1, 0, 650),
            'dni_s' => fake()->randomFloat(1, 0, 800),
            'dhi_s' => fake()->randomFloat(1, 0, 250),
            'temp_c' => fake()->randomFloat(1, -2, 32),
            'wind_ms' => fake()->randomFloat(1, 0, 9),
            'kwh_expected' => fake()->randomFloat(3, 0, 2.8),
            'kwh_measured' => fake()->randomFloat(3, 0, 2.8),
        ];
    }
}
