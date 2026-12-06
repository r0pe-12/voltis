<?php

namespace Tests\Feature\Economics;

use App\Contracts\Data\EconomicsInput;
use App\Support\Parameters;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Inputs and parameter values of the economics tests. The tariffs and the
 * discount are made up for the tests only (docs/superpowers/plans/review/
 * economics_reference.py has the same values as TARIFFS and DISCOUNT); the
 * monthly yields are the showcase roof (real-data.json → pvgis.kwh_month).
 */
final class EconomicsFixture
{
    /**
     * Monthly yields of the showcase roof in kWh, January first.
     *
     * @var list<float>
     */
    public const array SHOWCASE_KWH_MONTH = [246.0, 273.0, 409.0, 468.0, 533.0, 569.0, 620.0, 578.0, 460.0, 374.0, 244.0, 219.0];

    /**
     * Everything the net metering savings without a discount and the
     * consumption converter read, except nt_share_sunday (kept from the seed).
     *
     * @var array<string, float>
     */
    public const array TARIFFS = [
        'energy_price_vt' => 0.10,
        'energy_price_nt' => 0.05,
        'network_fee_vt' => 0.04,
        'network_fee_nt' => 0.02,
        'network_losses_fee_vt' => 0.02,
        'network_losses_fee_nt' => 0.01,
        'oie_fee' => 0.01,
        'oie_free_kwh_month' => 300.0,
        'vat_rate' => 0.21,
        'consumption_nt_share' => 0.3,
    ];

    /**
     * The two discounts and the monthly limit for them.
     *
     * @var array<string, float>
     */
    public const array DISCOUNT = [
        'discount_rate_a' => 0.38,
        'discount_rate_b' => 0.215,
        'discount_max_kwh_period' => 500.0,
    ];

    /**
     * Writes one row per key valid from $validFrom without an end. With
     * $replaceHistory the other rows of the key (also the 2027 and 2028 rows of
     * ParametersSeeder) are deleted first, so the value holds on every date;
     * without it the row is added next to the existing ones.
     *
     * @param  array<string, ?float>  $values
     */
    public static function setParameters(array $values, bool $needsSource = false, string $validFrom = '2026-01-01', bool $replaceHistory = true): void
    {
        foreach ($values as $key => $value) {
            if ($replaceHistory) {
                DB::table('parameters')->where('key', $key)->delete();
            }

            DB::table('parameters')->updateOrInsert(
                ['key' => $key, 'valid_from' => $validFrom],
                ['value' => $value, 'needs_source' => $needsSource, 'valid_to' => null, 'source_label' => 'test'],
            );
        }

        Cache::forget('voltis.parameters');
        app()->forgetInstance(Parameters::class);
    }

    /**
     * The showcase input (3.9 kWp, 4994 kWh a year, 5000 kWh consumption,
     * no discount); null monthly yields mean SHOWCASE_KWH_MONTH.
     *
     * @param  list<float>|null  $kwhMonth
     * @param  list<float>|null  $consumptionKwhMonth
     */
    public static function input(
        float $kwp = 3.9,
        float $kwhYear = 4994.0,
        ?array $kwhMonth = null,
        float $annualConsumptionKwh = 5000.0,
        bool $hasDiscount = false,
        ?float $pricePerKwpOverride = null,
        ?array $consumptionKwhMonth = null,
    ): EconomicsInput {
        return new EconomicsInput(
            kwp: $kwp,
            kwhYear: $kwhYear,
            kwhMonth: $kwhMonth ?? self::SHOWCASE_KWH_MONTH,
            annualConsumptionKwh: $annualConsumptionKwh,
            hasDiscount: $hasDiscount,
            pricePerKwpOverride: $pricePerKwpOverride,
            consumptionKwhMonth: $consumptionKwhMonth,
        );
    }
}
