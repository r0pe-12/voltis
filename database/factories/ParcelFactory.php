<?php

namespace Database\Factories;

use App\Models\Parcel;
use App\Support\Geo;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A cadastral parcel in Podgorica as cached from eMapa (K.O. in capitals, as eMapa returns it).
 *
 * @extends Factory<Parcel>
 */
class ParcelFactory extends Factory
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

        return [
            'id' => fake()->unique()->numberBetween(500000, 999999),
            'parcel_no' => fake()->numberBetween(1000, 3999).'/'.fake()->numberBetween(1, 299),
            'cadastral_municipality' => fake()->randomElement(['PODGORICA I', 'PODGORICA II', 'PODGORICA III']),
            'municipality' => 'Podgorica',
            'geom' => Geo::fromGeoJson([
                'type' => 'MultiPolygon',
                'coordinates' => [[BuildingFactory::rectangleRing($lat, $lng, fake()->randomFloat(1, 15, 40), fake()->randomFloat(1, 15, 40))]],
            ]),
            'fetched_at' => now(),
        ];
    }
}
