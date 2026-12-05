<?php

namespace Database\Factories;

use App\Models\MontenegroBorder;
use App\Support\Geo;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\File;

/**
 * The real state border of Montenegro (OpenStreetMap relation 53296, Nominatim GeoJSON).
 * It is the border MontenegroBorderSeeder loads (database/seeders/data/montenegro-border.geojson),
 * so tests that use the factory and tests that seed check against the same border; until
 * that file exists, the simplified copy in docs/design/data.
 *
 * @extends Factory<MontenegroBorder>
 */
class MontenegroBorderFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $path = database_path('seeders/data/montenegro-border.geojson');

        if (! File::exists($path)) {
            $path = base_path('docs/design/data/montenegro-border.geojson');
        }

        /** @var array{features: list<array{geometry: array<string, mixed>}>} $border */
        $border = File::json($path, JSON_THROW_ON_ERROR);

        return [
            'id' => 1,
            'geom' => Geo::multi(Geo::fromGeoJson($border['features'][0]['geometry'])),
        ];
    }
}
