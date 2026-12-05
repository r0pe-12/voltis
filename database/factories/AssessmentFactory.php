<?php

namespace Database\Factories;

use App\Models\Assessment;
use App\Models\Roof;
use App\Support\Horizon;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\File;

/**
 * An assessment of roof 2090/144 for resources/js/fixtures/assess.request.json, in the
 * column shapes of the pvgis-assess plan ("Ugovor: primjer assess.json i oblici JSON
 * kolona"). By default it is anonymous (no roof); the showcase state is the stored
 * assessment of the showcase roof.
 *
 * @extends Factory<Assessment>
 */
class AssessmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $columns = self::assessmentOfRoof2090();

        return [
            'roof_id' => null,
            ...$columns,
            'horizon_hash' => Horizon::hash($columns['horizon']['combined']),
            'fetched_at' => now(),
        ];
    }

    /**
     * The assessment of the showcase roof. `roof_id` becomes a new showcase roof only
     * when no roof is given; with an existing roof call
     * `Assessment::factory()->showcase()->create(['roof_id' => $roof->id])`.
     */
    public function showcase(): static
    {
        return $this->state(fn (array $attributes): array => [
            ...self::showcaseAttributes(),
            'roof_id' => $attributes['roof_id'] ?? Roof::factory()->showcase(),
        ]);
    }

    /**
     * The showcase assessment as the showcase state and DemoRoofsSeeder write it.
     * Plain data without Faker, so the seeder works where dev dependencies are not
     * installed; the caller adds `roof_id`.
     *
     * @return array{
     *     lat: float,
     *     lng: float,
     *     tilt_deg: float,
     *     aspect_deg: float,
     *     kwp: float,
     *     kwh_year: float,
     *     kwh_month: list<int>,
     *     specific_yield: float,
     *     inputs: array<string, mixed>,
     *     roof_geometry: array<string, mixed>,
     *     horizon: array{terrain: list<float>, buildings: null, combined: list<float>},
     *     in_montenegro: bool,
     *     rules_fired: array<string, mixed>,
     *     economics: array<string, mixed>,
     *     source_version: string,
     *     horizon_hash: string,
     *     fetched_at: CarbonImmutable,
     * }
     */
    public static function showcaseAttributes(): array
    {
        $columns = self::assessmentOfRoof2090();

        return [
            ...$columns,
            'horizon_hash' => Horizon::hash($columns['horizon']['combined']),
            'fetched_at' => CarbonImmutable::parse('2026-12-04T09:45:49Z'),
        ];
    }

    /**
     * Every column except `roof_id`, `horizon_hash` and `fetched_at`: roof, production
     * and horizon from docs/design/data/real-data.json, rules from the pvgis-assess
     * example and economics from `python3 docs/superpowers/plans/review/economics_reference.py`
     * (case `cases.showcase_seed`).
     *
     * @return array{
     *     lat: float,
     *     lng: float,
     *     tilt_deg: float,
     *     aspect_deg: float,
     *     kwp: float,
     *     kwh_year: float,
     *     kwh_month: list<int>,
     *     specific_yield: float,
     *     inputs: array<string, mixed>,
     *     roof_geometry: array<string, mixed>,
     *     horizon: array{terrain: list<float>, buildings: null, combined: list<float>},
     *     in_montenegro: bool,
     *     rules_fired: array<string, mixed>,
     *     economics: array<string, mixed>,
     *     source_version: string,
     * }
     */
    private static function assessmentOfRoof2090(): array
    {
        /** @var array<string, mixed> $request */
        $request = File::json(resource_path('js/fixtures/assess.request.json'), JSON_THROW_ON_ERROR);

        return [
            'lat' => 42.43226,
            'lng' => 19.27724,
            'tilt_deg' => 30.0,
            'aspect_deg' => 55.0,
            'kwp' => 3.9,
            'kwh_year' => 4994.0,
            'kwh_month' => [246, 273, 409, 468, 533, 569, 620, 578, 460, 374, 244, 219],
            'specific_yield' => 1280.4,
            'inputs' => $request,
            'roof_geometry' => [
                'area_m2' => ['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa'],
                'usable_area_m2' => ['value' => 112.0, 'unit' => 'm²', 'src' => 'param:usable_factor'],
                'max_kwp' => ['value' => 25.2, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'],
                'aspect_deg' => ['value' => 55.0, 'src' => 'voltis'],
                'tilt_deg' => ['value' => 30.0, 'src' => 'param:default_tilt_sloped'],
                'centroid' => [42.43226, 19.27724],
                'in_montenegro' => true,
                'roof_height_m' => ['value' => 12.0, 'unit' => 'm', 'src' => 'emapa'],
                'aspect_method' => 'oriented_envelope',
                'horizon_source_keys' => ['pvgis'],
            ],
            'horizon' => [
                'terrain' => RoofFactory::SHOWCASE_HORIZON,
                'buildings' => null,
                'combined' => RoofFactory::SHOWCASE_HORIZON,
            ],
            'in_montenegro' => true,
            'rules_fired' => [
                'kwp' => 3.9,
                'regime' => 'net_metering',
                'pack_eligible' => true,
                'rules' => self::rulesOfRoof2090(),
                'warnings' => [],
                'variants' => [],
            ],
            'economics' => [
                'investment' => ['value' => 5070.0, 'unit' => 'EUR', 'src' => 'param:price_per_kwp'],
                'savings_year' => ['value' => 508.23, 'unit' => 'EUR', 'src' => 'voltis'],
                'payback_years' => ['value' => 10.0, 'unit' => 'years', 'src' => 'voltis'],
                'co2_kg_year' => ['value' => 3691.0, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'],
                'breakdown' => [
                    'regime' => 'net_metering',
                    'status' => 'complete',
                    'valid_on' => '2027-01-03',
                    'unconfirmed' => [],
                    'nt_share' => 0.142857,
                    'kwh' => ['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 3913.3, 'surplus' => 1079.7],
                    'items' => [
                        'energy' => 186.45,
                        'network_fee' => 122.83,
                        'network_losses_fee' => 57.34,
                        'oie_fee' => 6.62,
                        'surplus_energy' => 56.6,
                        'discount' => 0.0,
                        'vat' => 78.38,
                    ],
                    'discount' => ['applied' => false, 'key' => null, 'rate' => null],
                    'months' => [
                        ['month' => 1, 'kwh' => 246.0, 'savings' => 36.12],
                        ['month' => 2, 'kwh' => 273.0, 'savings' => 36.36],
                        ['month' => 3, 'kwh' => 409.0, 'savings' => 94.18],
                        ['month' => 4, 'kwh' => 468.0, 'savings' => 38.1],
                        ['month' => 5, 'kwh' => 533.0, 'savings' => 38.68],
                        ['month' => 6, 'kwh' => 569.0, 'savings' => 39.0],
                        ['month' => 7, 'kwh' => 620.0, 'savings' => 39.45],
                        ['month' => 8, 'kwh' => 578.0, 'savings' => 39.08],
                        ['month' => 9, 'kwh' => 460.0, 'savings' => 38.03],
                        ['month' => 10, 'kwh' => 374.0, 'savings' => 37.26],
                        ['month' => 11, 'kwh' => 244.0, 'savings' => 36.1],
                        ['month' => 12, 'kwh' => 219.0, 'savings' => 35.88],
                    ],
                ],
                'source_keys' => [
                    'param:price_per_kwp', 'param:simplified_max_kw', 'param:prosumer_max_kw', 'param:cedis_decision_days',
                    'param:nt_share_sunday', 'param:consumption_nt_share', 'param:energy_price_vt', 'param:energy_price_nt',
                    'param:network_fee_vt', 'param:network_fee_nt', 'param:network_losses_fee_vt', 'param:network_losses_fee_nt',
                    'param:oie_fee', 'param:oie_free_kwh_month', 'param:vat_rate', 'voltis',
                ],
            ],
            'source_version' => 'pvgis-5.3 (seed)',
        ];
    }

    /**
     * Rules R1–R12 as fired for roof 2090/144 (pvgis-assess example).
     *
     * @return list<array{id: string, fired: bool, title: string, explanation: string, basis: string}>
     */
    private static function rulesOfRoof2090(): array
    {
        return [
            ['id' => 'R1', 'fired' => true, 'title' => 'Snaga prati godišnju potrošnju', 'explanation' => '5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.', 'basis' => 'naše zaključivanje iz čl. 68'],
            ['id' => 'R2', 'fired' => false, 'title' => 'Krov ograničava snagu', 'explanation' => 'Ne važi: krov prima do 25,2 kWp, a ciljna snaga je 3,9 kWp.', 'basis' => 'geometrija'],
            ['id' => 'R3', 'fired' => false, 'title' => 'Priključna snaga ograničava', 'explanation' => 'Ne važi: 3,9 kW je manje od priključne snage (11 kW).', 'basis' => 'Zakon o OIE čl. 62 st. 1'],
            ['id' => 'R4', 'fired' => true, 'title' => 'Do 16 kW: neto mjerenje', 'explanation' => 'Pojednostavljeni postupak; CEDIS odlučuje u roku od 30 dana.', 'basis' => 'čl. 62, 64, 66, 68'],
            ['id' => 'R5', 'fired' => false, 'title' => 'Od 16 do 50 kW: neto obračun', 'explanation' => 'Ne važi: 3,9 kW je do 16 kW.', 'basis' => 'čl. 69'],
            ['id' => 'R6', 'fired' => false, 'title' => 'Strana krova je nepovoljna', 'explanation' => 'Ne važi: voda gleda 55° od juga (do 90°).', 'basis' => 'naše pravilo'],
            ['id' => 'R7', 'fired' => false, 'title' => 'Zajednički kupac-proizvođač', 'explanation' => 'Ne važi: objekat nije stambena zgrada sa više stanova.', 'basis' => 'čl. 71'],
            ['id' => 'R8', 'fired' => false, 'title' => 'Popust na struju', 'explanation' => 'Ne važi: nemaš popust na struju.', 'basis' => 'EPCG popusti'],
            ['id' => 'R9', 'fired' => true, 'title' => 'Snaga u granicama priključka', 'explanation' => '3,9 kW ne prelazi priključnu snagu (11 kW).', 'basis' => 'čl. 62 st. 1'],
            ['id' => 'R10', 'fired' => true, 'title' => 'Možeš dobiti paket dokumenata', 'explanation' => 'Snaga je do 16 kW i objekat je u Crnoj Gori.', 'basis' => 'čl. 62 st. 4; 153-DEV t. 2'],
            ['id' => 'R11', 'fired' => false, 'title' => 'Monofazni priključak', 'explanation' => 'Ne važi: priključak je trofazni.', 'basis' => 'čl. 62 st. 4'],
            ['id' => 'R12', 'fired' => false, 'title' => 'Zajedničko djelovanje u zgradi', 'explanation' => 'Ne važi: objekat nije stambena zgrada sa više stanova.', 'basis' => 'Pravilnik 3.6.2026, čl. 9, 20–22'],
        ];
    }
}
