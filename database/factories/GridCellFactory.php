<?php

namespace Database\Factories;

use App\Models\GridCell;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A 0.025° weather grid cell around Podgorica with its PVGIS optimum yield. A test can
 * make each of the 80 cells once; the cells come from their own unique pool, so other
 * factories' unique numbers do not use them up.
 *
 * @extends Factory<GridCell>
 */
class GridCellFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        /** @var array{lat: float, lng: float} $center */
        $center = fake()->unique()->randomElement(self::podgoricaCells());

        return [
            'cell' => sprintf('%.4f_%.4f', $center['lat'], $center['lng']),
            'lat' => $center['lat'],
            'lng' => $center['lng'],
            'optimal_specific_yield' => fake()->randomFloat(1, 1380, 1430),
            'fetched_at' => now(),
        ];
    }

    /**
     * Centres of the 8 × 10 cells from 42.35° N / 19.15° E to 42.55° N / 19.40° E.
     *
     * @return list<array{lat: float, lng: float}>
     */
    private static function podgoricaCells(): array
    {
        $cells = [];

        foreach (range(0, 79) as $index) {
            $cells[] = [
                'lat' => round((1694 + intdiv($index, 10) + 0.5) * 0.025, 4),
                'lng' => round((766 + $index % 10 + 0.5) * 0.025, 4),
            ];
        }

        return $cells;
    }
}
