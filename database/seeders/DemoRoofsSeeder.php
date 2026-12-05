<?php

namespace Database\Seeders;

use App\Models\Assessment;
use App\Models\Roof;
use App\Models\User;
use App\Support\Geo;
use App\Support\GridCell;
use App\Support\Horizon;
use Database\Factories\AssessmentFactory;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * The demo user (config('voltis.demo_email')) with the eight demo roofs of design
 * spec §9 from data/demo_roofs.geojson: seven OpenStreetMap buildings and roof
 * 2090/144 as the showcase roof, plus the stored assessment of the showcase roof.
 * The seeder reads only files and never reaches the network or Faker. Re-running
 * it updates the demo roofs (matched by label) instead of adding new ones.
 *
 * @phpstan-type DemoRoofProperties array{
 *     osm_way_id?: int,
 *     label: string,
 *     roof_type: 'flat'|'mono'|'gable',
 *     tilt_deg: float,
 *     aspect_deg: float,
 *     aspect_source?: 'precomputed',
 *     kwp: float,
 *     connection_kw: float,
 *     phases: int,
 *     building_type: 'house'|'apartment_building'|'other',
 *     horizon36: list<float>,
 *     emapa_building_id?: int,
 *     is_showcase?: bool,
 * }
 */
class DemoRoofsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $demoUser = User::query()->firstOrCreate(['email' => config('voltis.demo_email')]);

        /** @var array{features: list<array{geometry: array<string, mixed>, properties: DemoRoofProperties}>} $demoRoofs */
        $demoRoofs = File::json(database_path('seeders/data/demo_roofs.geojson'), JSON_THROW_ON_ERROR);

        foreach ($demoRoofs['features'] as $feature) {
            $roof = $this->writeRoof($demoUser, $feature['geometry'], $feature['properties']);

            if ($roof->is_showcase) {
                $this->writeShowcaseAssessment($roof);
            }
        }
    }

    /**
     * Write one roof: area in UTM 34N and grid cell from the centroid of its outline;
     * the stored horizon is the terrain horizon (buildings are not known yet).
     *
     * @param  array<string, mixed>  $outline  GeoJSON polygon in longitude/latitude
     * @param  DemoRoofProperties  $properties
     */
    private function writeRoof(User $owner, array $outline, array $properties): Roof
    {
        $geom = Geo::fromGeoJson($outline);
        $measures = $this->measure($geom);

        $roof = Roof::query()->firstOrNew(['user_id' => $owner->id, 'label' => $properties['label']]);

        $roof->forceFill([
            'building_id' => null,
            'emapa_building_id' => $properties['emapa_building_id'] ?? null,
            'geom' => $geom,
            'area_m2' => round($measures['area_m2'], 2),
            'roof_type' => $properties['roof_type'],
            'tilt_deg' => (float) $properties['tilt_deg'],
            'aspect_deg' => (float) $properties['aspect_deg'],
            'usable_factor' => null,
            'kwp' => (float) $properties['kwp'],
            'connection_kw' => (float) $properties['connection_kw'],
            'phases' => (int) $properties['phases'],
            'building_type' => $properties['building_type'],
            'has_discount' => false,
            'horizon_json' => Horizon::combine($properties['horizon36'], null),
            'grid_cell' => GridCell::forPoint($measures['lat'], $measures['lng']),
            'is_showcase' => $properties['is_showcase'] ?? false,
        ])->save();

        return $roof;
    }

    /**
     * Area in square metres (UTM 34N) and centroid of an outline, measured on
     * `select (select <outline>) as geom`; PostgreSQL names the unaliased area
     * column after its function, `st_area`.
     *
     * @return array{area_m2: float, lat: float, lng: float}
     */
    private function measure(Expression $outline): array
    {
        $measures = DB::query()
            ->fromSub(DB::query()->selectSub(DB::query()->select($outline), 'geom'), 'outline')
            ->select(Geo::areaM2())
            ->selectRaw('ST_Y(ST_Centroid(geom)) as lat, ST_X(ST_Centroid(geom)) as lng')
            ->sole();

        return [
            'area_m2' => (float) $measures->st_area,
            'lat' => (float) $measures->lat,
            'lng' => (float) $measures->lng,
        ];
    }

    /**
     * The stored assessment of the showcase roof, the same content as
     * Assessment::factory()->showcase(), so the landing page and Moj krov have a
     * real assessment before the pvgis-assess stream runs.
     */
    private function writeShowcaseAssessment(Roof $showcaseRoof): void
    {
        $attributes = AssessmentFactory::showcaseAttributes();

        Assessment::query()->updateOrCreate(
            ['roof_id' => $showcaseRoof->id, 'source_version' => $attributes['source_version']],
            $attributes,
        );
    }
}
