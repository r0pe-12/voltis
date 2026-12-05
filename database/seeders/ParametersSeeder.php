<?php

namespace Database\Seeders;

use App\Models\Parameter;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;

/**
 * Tariffs, prices, factors and losses with their sources (Faza A plan, Task 6;
 * decision P1 of 5.12.2026). Energy and network prices are EUR/kWh without VAT;
 * price_per_kwp is the gross price with VAT. No row has an end date: of several
 * rows of a key the one with the latest valid_from wins (App\Support\Parameters).
 * Keys with one row are valid from 2026-01-01 (seed convention); the actual start
 * of validity stands in the source label. Re-running the seeder updates the rows.
 */
class ParametersSeeder extends Seeder
{
    /**
     * Cache key of App\Support\Parameters; forgetting it makes the new rows visible at once.
     */
    private const string PARAMETERS_CACHE_KEY = 'voltis.parameters';

    private const string SPEC_URL = 'docs/SPEC.md';

    private const string PVGIS_URL = 'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/getting-started-pvgis/api-non-interactive-service_en';

    private const string PVLIB_FAIMAN_URL = 'https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.temperature.faiman.html';

    private const string TRINA_URL = 'https://www-cdn.trinasolar.com/wwwstorage/sites/8/260227_Datasheet_Vertex-S_NEG9R.28_DE_2026_A_web.pdf';

    private const string EPCG_PRICES_URL = 'https://www.epcg.com/cijene';

    private const string EPCG_GOLDEN_TEAM_URL = 'https://www.epcg.com/zlatni-tim';

    private const string CEDIS_PRICES_2026_URL = 'https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf';

    private const string CEDIS_DECISION_2027_URL = 'https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf';

    private const string RENEWABLES_LAW_URL = 'https://regagen.co.me/wp-content/uploads/2025/01/20250131_Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf';

    private const string CEDIS_PRICES_2026_LABEL = 'REGAGEN, CEDIS privremene cijene 2026';

    private const string CEDIS_DECISION_2027_LABEL = 'REGAGEN Odluka 26/2902-22';

    private const string CEDIS_PRICES_2028_LABEL = 'REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)';

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        Parameter::query()->upsert(
            $this->rows(),
            Parameter::KEY_COLUMNS,
            ['value', 'unit', 'valid_to', 'source_label', 'source_url', 'source_date', 'needs_source', 'note'],
        );

        Cache::forget(self::PARAMETERS_CACHE_KEY);
    }

    /**
     * The 60 rows of the 46 keys.
     *
     * @return list<array{key: string, valid_from: string, value: float, unit: string, valid_to: null, source_label: string, source_url: string, source_date: null, needs_source: bool, note: null}>
     */
    private function rows(): array
    {
        return [
            $this->row('system_loss', 0.14, 'fraction', 'PVGIS / SPEC §6.3', self::PVGIS_URL),
            $this->row('albedo', 0.2, 'fraction', 'Open-Meteo Satellite (pretpostavka GTI) / SPEC §5.1', self::SPEC_URL),
            $this->row('faiman_u0', 25.0, 'W/m²K', 'pvlib `temperature.faiman`', self::PVLIB_FAIMAN_URL),
            $this->row('faiman_u1', 6.84, 'W·s/m³K', 'pvlib `temperature.faiman`', self::PVLIB_FAIMAN_URL),
            $this->row('gamma_pdc', -0.0029, '1/°C', 'Trina Vertex S+ NEG9R.28, TSM_DE_2026_A', self::TRINA_URL),
            $this->row(
                'usable_factor', 0.70, 'fraction',
                'NREL/TP-6A20-65298, Tabela 1 (0,70; isti za kose krovove jer Voltis računa na cijeloj površini vode, sa ivicama i preprekama)',
                'https://docs.nlr.gov/docs/fy16osti/65298.pdf',
            ),
            $this->row('panel_wp_per_m2', 225, 'Wp/m²', 'Trina Vertex S+ NEG9R.28, TSM_DE_2026_A (450 Wp / 1,998 m²)', self::TRINA_URL),
            $this->row(
                'assumed_building_height', 6.0, 'm',
                'Pretpostavka P+1 = 2 × `floor_height`; MONSTAT 55/2025 (posredno)',
                'https://www.monstat.org/uploads/files/popis%202021/saopstenja/RELEASE_DWELLINGS%202023_IV.pdf',
                needsSource: true,
            ),
            $this->row(
                'floor_height', 3.0, 'm',
                'Pretpostavka; najviše 3,5 m po Pravilniku od 2.6.2026, tač. 15.6.2',
                'https://www.sluzbenilist.me/propisi/394711/download',
            ),
            $this->row('default_tilt_sloped', 30, '°', 'SPEC §6.1', self::SPEC_URL),
            $this->row('neighbor_radius', 150, 'm', 'SPEC §6.2', self::SPEC_URL),
            $this->row(
                'price_per_kwp', 1300, 'EUR/kWp',
                'Emanuel Gruppe, 5 kW na mreži, cijena sa PDV-om (donja granica)',
                'https://emanuel-gruppe.me/solarni-paneli/ugradnja-za-kuce/',
            ),
            $this->row('energy_price_vt', 0.052424, 'EUR/kWh', 'EPCG cjenovnik 2026, Tabela 1, Osnovni model', self::EPCG_PRICES_URL),
            $this->row('energy_price_nt', 0.026212, 'EUR/kWh', 'EPCG cjenovnik 2026, Tabela 1, Osnovni model', self::EPCG_PRICES_URL),
            $this->row('network_fee_vt', 0.039178, 'EUR/kWh', self::CEDIS_PRICES_2026_LABEL.', tač. 3e', self::CEDIS_PRICES_2026_URL),
            $this->row('network_fee_vt', 0.034534, 'EUR/kWh', self::CEDIS_DECISION_2027_LABEL.', tač. 7e', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('network_fee_vt', 0.034084, 'EUR/kWh', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row('network_fee_nt', 0.019589, 'EUR/kWh', self::CEDIS_PRICES_2026_LABEL.', tač. 3e', self::CEDIS_PRICES_2026_URL),
            $this->row('network_fee_nt', 0.017267, 'EUR/kWh', self::CEDIS_DECISION_2027_LABEL.', tač. 7e', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('network_fee_nt', 0.017042, 'EUR/kWh', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row('network_losses_fee_vt', 0.019130, 'EUR/kWh', self::CEDIS_PRICES_2026_LABEL.', tač. 5d', self::CEDIS_PRICES_2026_URL),
            $this->row('network_losses_fee_vt', 0.016123, 'EUR/kWh', self::CEDIS_DECISION_2027_LABEL.', tač. 9d', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('network_losses_fee_vt', 0.015856, 'EUR/kWh', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row('network_losses_fee_nt', 0.009565, 'EUR/kWh', self::CEDIS_PRICES_2026_LABEL.', tač. 5d', self::CEDIS_PRICES_2026_URL),
            $this->row('network_losses_fee_nt', 0.008062, 'EUR/kWh', self::CEDIS_DECISION_2027_LABEL.', tač. 9d', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('network_losses_fee_nt', 0.007928, 'EUR/kWh', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row('oie_fee', 0.00473, 'EUR/kWh', 'EPCG cjenovnik 2026, Tabela 2, OIE2', 'https://www.epcg.com/_next/static/media/table_2.4bd8a554.png'),
            $this->row(
                'discount_rate_a', 0.38, 'fraction',
                'EPCG, Zlatni tim 2026 — odluka EPCG važi do 31.12.2026; za 2027. nije objavljena',
                self::EPCG_GOLDEN_TEAM_URL,
            ),
            $this->row(
                'discount_rate_b', 0.215, 'fraction',
                'EPCG saopštenje 09.02.2026 (Portal RTPV) — odluka EPCG važi do 31.12.2026; za 2027. nije objavljena',
                'https://tvpljevlja.me/2026/02/09/epcg-popusti-na-racune-za-elektricnu-energiju-za-uredne-platise/',
            ),
            $this->row('nt_share_sunday', 0.142857, 'fraction', 'SPEC §8 (1/7)', self::SPEC_URL),
            $this->row('net_billing_discount', 0.05, 'fraction', 'Zakon OIE (82/24), čl. 69 st. 5 — samo neto obračun', self::RENEWABLES_LAW_URL),
            $this->row('simplified_max_kw', 16, 'kW', 'Zakon OIE (82/24), čl. 62 st. 4 i čl. 66 st. 1 t. 1', self::RENEWABLES_LAW_URL),
            $this->row(
                'prosumer_max_kw', 50, 'kW',
                'Zakon OIE (82/24), čl. 66 st. 1 t. 2 — gornja granica neto obračuna; iznad je komercijalna šema, van obima Voltisa',
                self::RENEWABLES_LAW_URL,
            ),
            $this->row(
                'emission_factor_ifi', 0.739, 'kg/kWh',
                'IFI v3.2 (UNFCCC), CM intermitentna, Montenegro',
                'https://unfccc.int/sites/default/files/resource/Harmonized_IFI_Default_Grid_Factors_2021_v3.2_0.xlsx',
            ),
            $this->row(
                'consumption_nt_share', 0.36, 'fraction',
                'REGAGEN Odluka CEDIS 2024–2025, Tabela 11 (0,4 kV, dvotarifno)',
                'https://regagen.co.me/wp-content/uploads/2023/11/2023.11.28_CEDIS_Odluka-RDP-i-cijene-za-2024.-i-2025-1.pdf',
            ),
            $this->row('fixed_fee_monthly_le_8kw', 0.6916, 'EUR/mj', self::CEDIS_PRICES_2026_LABEL.', tač. 4', self::CEDIS_PRICES_2026_URL),
            $this->row('fixed_fee_monthly_le_8kw', 0.5817, 'EUR/mj', self::CEDIS_DECISION_2027_LABEL.', tač. 8a', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('fixed_fee_monthly_le_8kw', 0.5482, 'EUR/mj', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row('fixed_fee_monthly_le_16kw', 1.3832, 'EUR/mj', self::CEDIS_PRICES_2026_LABEL.', tač. 4', self::CEDIS_PRICES_2026_URL),
            $this->row('fixed_fee_monthly_le_16kw', 1.1633, 'EUR/mj', self::CEDIS_DECISION_2027_LABEL.', tač. 8b', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('fixed_fee_monthly_le_16kw', 1.0963, 'EUR/mj', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row('fixed_fee_monthly_le_34_5kw', 2.9824, 'EUR/mj', self::CEDIS_PRICES_2026_LABEL.', tač. 4', self::CEDIS_PRICES_2026_URL),
            $this->row('fixed_fee_monthly_le_34_5kw', 2.5085, 'EUR/mj', self::CEDIS_DECISION_2027_LABEL.', tač. 8c', self::CEDIS_DECISION_2027_URL, '2027-01-01'),
            $this->row('fixed_fee_monthly_le_34_5kw', 2.3639, 'EUR/mj', self::CEDIS_PRICES_2028_LABEL, self::CEDIS_DECISION_2027_URL, '2028-01-01'),
            $this->row(
                'oie_free_kwh_month', 300, 'kWh/mj',
                'Uredba o naknadi za OIE, Sl. list CG 29/19, čl. 4 — prvih 300 kWh mjesečno bez naknade',
                'https://regagen.co.me/wp-content/uploads/2021/12/20210325_Uredba_o_naknadi_za_podsticanje_proizvodnje_elektricne_energije_iz_obnovljivih_izvora_i_visokoefikasne_kogeneracije.pdf',
            ),
            $this->row(
                'discount_max_kwh_period', 500, 'kWh',
                'EPCG, Zlatni tim 2026 — popust samo za mjesec do 500 kWh; odluka važi do 31.12.2026, za 2027. nije objavljena',
                self::EPCG_GOLDEN_TEAM_URL,
            ),
            $this->row(
                'vat_rate', 0.21, 'fraction',
                'Zakon o PDV, prečišćeni tekst do 12/2026, čl. 24',
                'https://www.gov.me/en/documents/734c0a71-0f52-4e02-9407-f48a47673839',
            ),
            $this->row('calibration_min_days', 14, 'days', 'SPEC §6.5', self::SPEC_URL),
            $this->row('calibration_max_days', 30, 'days', 'SPEC §6.5', self::SPEC_URL),
            $this->row('calibration_k_min', 0.6, '–', 'SPEC §6.5', self::SPEC_URL),
            $this->row('calibration_k_max', 1.1, '–', 'SPEC §6.5', self::SPEC_URL),
            $this->row('cedis_decision_days', 30, 'days', 'Zakon OIE (82/24), čl. 62 st. 6', self::RENEWABLES_LAW_URL),
            $this->row('orientation_yield_optimum', 1411, 'kWh/kWp', 'SPEC §6.1 (PVGIS 5.3, centar Podgorice, 26.11.2026)', self::SPEC_URL),
            $this->row('orientation_yield_south_30', 1402, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
            $this->row('orientation_yield_southeast_30', 1325, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
            $this->row('orientation_yield_southwest_30', 1314, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
            $this->row('orientation_yield_east_30', 1123, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
            $this->row('orientation_yield_west_30', 1109, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
            $this->row('orientation_yield_north_30', 767, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
            $this->row('orientation_yield_flat_0', 1185, 'kWh/kWp', 'SPEC §6.1', self::SPEC_URL),
        ];
    }

    /**
     * One open-ended row; the source date is not recorded (null).
     *
     * @return array{key: string, valid_from: string, value: float, unit: string, valid_to: null, source_label: string, source_url: string, source_date: null, needs_source: bool, note: null}
     */
    private function row(
        string $key,
        float $value,
        string $unit,
        string $sourceLabel,
        string $sourceUrl,
        string $validFrom = '2026-01-01',
        bool $needsSource = false,
    ): array {
        return [
            'key' => $key,
            'valid_from' => $validFrom,
            'value' => $value,
            'unit' => $unit,
            'valid_to' => null,
            'source_label' => $sourceLabel,
            'source_url' => $sourceUrl,
            'source_date' => null,
            'needs_source' => $needsSource,
            'note' => null,
        ];
    }
}
