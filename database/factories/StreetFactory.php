<?php

namespace Database\Factories;

use App\Models\Street;
use App\Support\Geo;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A street in Podgorica as imported from eMapa: one straight segment a few hundred metres long.
 *
 * @extends Factory<Street>
 */
class StreetFactory extends Factory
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
        $ring = BuildingFactory::rectangleRing($lat, $lng, fake()->randomFloat(0, 100, 400), fake()->randomFloat(0, 100, 400));

        return [
            'id' => fake()->unique()->numberBetween(100000000, 100999999),
            'name' => fake()->randomElement(AddressFactory::STREETS),
            'geom' => Geo::fromGeoJson(['type' => 'MultiLineString', 'coordinates' => [[$ring[0], $ring[2]]]]),
            'source' => 'emapa',
            'fetched_at' => now(),
        ];
    }
}
