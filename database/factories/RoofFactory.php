<?php

namespace Database\Factories;

use App\Models\Roof;
use App\Models\User;
use App\Support\Geo;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A saved roof in Podgorica; the showcase state is roof 2090/144 from
 * docs/design/data/real-data.json.
 *
 * @extends Factory<Roof>
 */
class RoofFactory extends Factory
{
    /**
     * Outline of roof 2090/144 (eMapa building 173393): `roof.outline_lonlat` from real-data.json.
     *
     * @var list<array{float, float}>
     */
    public const array SHOWCASE_OUTLINE = [
        [19.2772361, 42.4323531], [19.2773565, 42.4322291], [19.2772613, 42.4321798],
        [19.2772139, 42.43223], [19.2771435, 42.4323044], [19.2772361, 42.4323531],
    ];

    /**
     * Terrain horizon of roof 2090/144: `horizon.terrain_36_from_north_cw` from real-data.json.
     *
     * @var list<float>
     */
    public const array SHOWCASE_HORIZON = [
        3.8, 4.1, 2.8, 3.1, 4.5, 5.0, 4.6, 5.3, 5.3, 5.0, 4.9, 3.2, 3.1, 2.9, 2.4, 1.1, 1.1, 1.1,
        1.1, 1.8, 1.5, 1.1, 1.2, 1.2, 1.5, 1.9, 1.9, 1.9, 2.3, 2.0, 2.3, 1.6, 1.9, 2.3, 3.1, 3.5,
    ];

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $cellLat = fake()->randomElement([42.4125, 42.4375, 42.4625]);
        $cellLng = fake()->randomElement([19.2375, 19.2625, 19.2875]);
        $lat = round($cellLat + fake()->randomFloat(5, -0.01, 0.01), 6);
        $lng = round($cellLng + fake()->randomFloat(5, -0.01, 0.01), 6);
        $width = fake()->randomFloat(1, 8, 16);
        $depth = fake()->randomFloat(1, 7, 12);
        $roofType = fake()->randomElement(['flat', 'mono', 'gable']);
        $isSloped = $roofType !== 'flat';
        [$connectionKw, $phases] = fake()->randomElement([[6.9, 1], [11.0, 3], [17.3, 3]]);

        return [
            'user_id' => User::factory(),
            'building_id' => null,
            'emapa_building_id' => null,
            'geom' => Geo::fromGeoJson([
                'type' => 'Polygon',
                'coordinates' => [BuildingFactory::rectangleRing($lat, $lng, $width, $depth)],
            ]),
            'area_m2' => round($width * $depth, 2),
            'roof_type' => $roofType,
            'tilt_deg' => $isSloped ? 30.0 : 0.0,
            'aspect_deg' => $isSloped ? (float) fake()->numberBetween(-90, 90) : 0.0,
            'usable_factor' => null,
            'kwp' => fake()->randomFloat(1, 2, 6),
            'connection_kw' => $connectionKw,
            'phases' => $phases,
            'building_type' => 'house',
            'has_discount' => false,
            'horizon_json' => array_map(fn (): float => fake()->randomFloat(1, 0.5, 6), range(1, 36)),
            'grid_cell' => sprintf('%.4f_%.4f', $cellLat, $cellLng),
            'label' => sprintf('Podgorica, %s %d', fake()->randomElement(AddressFactory::STREETS), fake()->numberBetween(1, 120)),
            'is_showcase' => false,
            'forecast_fetched_at' => null,
            'satellite_fetched_at' => null,
        ];
    }

    /**
     * The landing-page roof 2090/144 (only one showcase roof may exist).
     */
    public function showcase(): static
    {
        return $this->state(fn (): array => self::showcaseAttributes());
    }

    /**
     * Roof 2090/144 as the showcase state and DemoRoofsSeeder write it. Plain data
     * without Faker, so the seeder works where dev dependencies are not installed;
     * the caller adds `user_id` and writes `geom` with forceFill().
     *
     * @return array{
     *     emapa_building_id: int,
     *     geom: Expression,
     *     area_m2: float,
     *     roof_type: 'gable',
     *     tilt_deg: float,
     *     aspect_deg: float,
     *     kwp: float,
     *     connection_kw: float,
     *     phases: int,
     *     building_type: 'house',
     *     has_discount: bool,
     *     horizon_json: list<float>,
     *     grid_cell: string,
     *     label: string,
     *     is_showcase: bool,
     * }
     */
    public static function showcaseAttributes(): array
    {
        return [
            'emapa_building_id' => 173393,
            'geom' => Geo::fromGeoJson(['type' => 'Polygon', 'coordinates' => [self::SHOWCASE_OUTLINE]]),
            'area_m2' => 159.93,
            'roof_type' => 'gable',
            'tilt_deg' => 30.0,
            'aspect_deg' => 55.0,
            'kwp' => 3.9,
            'connection_kw' => 11.0,
            'phases' => 3,
            'building_type' => 'house',
            'has_discount' => false,
            'horizon_json' => self::SHOWCASE_HORIZON,
            'grid_cell' => '42.4375_19.2875',
            'label' => 'Podgorica, kod ugla Dositeja Obradovića i Aerodromske',
            'is_showcase' => true,
        ];
    }
}
