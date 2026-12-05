<?php

namespace Database\Factories;

use App\Models\BuildingEmapa;
use App\Support\Geo;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A cadastral building in Podgorica as cached from eMapa (K.O. in capitals, as eMapa returns it).
 *
 * @extends Factory<BuildingEmapa>
 */
class BuildingEmapaFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $lat = fake()->latitude(42.42, 42.46);
        $lng = fake()->longitude(19.23, 19.29);
        $width = fake()->randomFloat(1, 8, 18);
        $depth = fake()->randomFloat(1, 7, 14);

        return [
            'id' => fake()->unique()->numberBetween(100000, 999999),
            'parcel_no' => fake()->numberBetween(1000, 3999).'/'.fake()->numberBetween(1, 299),
            'cadastral_municipality' => fake()->randomElement(['PODGORICA I', 'PODGORICA II', 'PODGORICA III']),
            'municipality' => 'Podgorica',
            'area_m2' => round($width * $depth, 2),
            'height_m' => fake()->randomFloat(1, 3, 15),
            'roof_code' => 'g',
            'geom' => Geo::fromGeoJson([
                'type' => 'MultiPolygon',
                'coordinates' => [[BuildingFactory::rectangleRing($lat, $lng, $width, $depth)]],
            ]),
            'fetched_at' => now(),
        ];
    }
}
