<?php

namespace Database\Factories;

use App\Models\Building;
use App\Support\Geo;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * An Overture building in Podgorica with a valid multipolygon and every attribute known.
 *
 * @extends Factory<Building>
 */
class BuildingFactory extends Factory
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
        $floors = fake()->numberBetween(1, 6);

        return [
            'id' => fake()->uuid(),
            'geom' => Geo::fromGeoJson([
                'type' => 'MultiPolygon',
                'coordinates' => [[self::rectangleRing($lat, $lng, fake()->randomFloat(1, 8, 20), fake()->randomFloat(1, 8, 16))]],
            ]),
            'class' => $floors >= 3 ? 'apartments' : 'house',
            'height' => round($floors * 3.0 + fake()->randomFloat(1, 0.5, 2.5), 1),
            'num_floors' => $floors,
            'roof_shape' => fake()->randomElement(['gabled', 'hipped', 'flat']),
            'roof_direction' => fake()->randomFloat(1, 0, 179.9),
            'source' => fake()->randomElement(['OpenStreetMap', 'Microsoft ML Buildings', 'Google Open Buildings']),
            'imported_at' => now(),
        ];
    }

    /**
     * Closed ring ([lng, lat] pairs, 7 decimals) of a north-aligned rectangle of the given
     * size in metres centred on a point; metres per degree follow the WGS 84 ellipsoid.
     *
     * @return list<array{float, float}>
     */
    public static function rectangleRing(float $lat, float $lng, float $widthM, float $depthM): array
    {
        $latitude = deg2rad($lat);
        $halfLat = $depthM / 2 / (111132.954 - 559.822 * cos(2 * $latitude));
        $halfLng = $widthM / 2 / (111412.84 * cos($latitude));

        $south = round($lat - $halfLat, 7);
        $north = round($lat + $halfLat, 7);
        $west = round($lng - $halfLng, 7);
        $east = round($lng + $halfLng, 7);

        return [[$west, $south], [$east, $south], [$east, $north], [$west, $north], [$west, $south]];
    }
}
