<?php

namespace Database\Seeders;

use App\Models\MontenegroBorder;
use App\Support\Geo;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;

/**
 * The state border of Montenegro (OpenStreetMap relation 53296, including the
 * territorial sea) from data/montenegro-border.geojson, the Nominatim lookup
 * response fetched once on 2026-12-05. The seeder reads only that file.
 */
class MontenegroBorderSeeder extends Seeder
{
    /**
     * Id of the single border row (the one MontenegroBorderFactory writes).
     */
    private const int BORDER_ID = 1;

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        /** @var array{features: list<array{geometry: array<string, mixed>}>} $border */
        $border = File::json(database_path('seeders/data/montenegro-border.geojson'), JSON_THROW_ON_ERROR);

        MontenegroBorder::query()->upsert(
            [['id' => self::BORDER_ID, 'geom' => Geo::multi(Geo::fromGeoJson($border['features'][0]['geometry']))]],
            ['id'],
            ['geom'],
        );
    }
}
