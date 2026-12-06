<?php

use App\Contracts\Data\Economics;
use App\Contracts\SavingsCalculator;
use App\Services\Economics\TariffSnapshot;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:45', 'Europe/Podgorica'));
    $this->seed(ParametersSeeder::class);
});

function savings(mixed ...$input): Economics
{
    return app(SavingsCalculator::class)->calculate(EconomicsFixture::input(...$input));
}

// cases.showcase_seed (P5: krov 2090/144, 5.000 kWh/god, bez popusta, seed P1, valid_on 2027-01-03)
it('values the showcase roof with the seeded tariffs', function () {
    $economics = savings();

    expect($economics->investment)->toBe(5070.0)
        ->and($economics->savingsYear)->toBe(508.23)
        ->and($economics->paybackYears)->toBe(10.0)
        ->and($economics->breakdown['status'])->toBe('complete')
        ->and($economics->breakdown['valid_on'])->toBe('2027-01-03')
        ->and($economics->breakdown['unconfirmed'])->toBe([])
        ->and($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 3913.3, 'surplus' => 1079.7])
        ->and($economics->breakdown['items'])->toBe([
            'energy' => 186.45, 'network_fee' => 122.83, 'network_losses_fee' => 57.34,
            'oie_fee' => 6.62, 'surplus_energy' => 56.6, 'discount' => 0.0, 'vat' => 78.38,
        ])
        ->and(array_column($economics->breakdown['months'], 'savings'))->toBe([
            36.12, 36.36, 94.18, 38.1, 38.68, 39.0, 39.45, 39.08, 38.03, 37.26, 36.1, 35.88,
        ]);
});

// cases.showcase_seed_assessed_nov
it('uses the 2026 network prices for a system that starts in 2026', function () {
    $this->travelTo(CarbonImmutable::parse('2026-11-01 10:00', 'Europe/Podgorica'));

    $economics = savings();

    expect($economics->breakdown['valid_on'])->toBe('2026-12-01')
        ->and($economics->breakdown['items']['network_fee'])->toBe(139.34)
        ->and($economics->breakdown['items']['network_losses_fee'])->toBe(68.04)
        ->and($economics->savingsYear)->toBe(541.15)
        ->and($economics->paybackYears)->toBe(9.4);
});

describe('with test tariffs', function () {
    beforeEach(fn () => EconomicsFixture::setParameters(EconomicsFixture::TARIFFS));

    // cases.tariffs_default
    it('values covered production at the full bill price with VAT', function () {
        $economics = savings();

        expect($economics->savingsYear)->toBe(841.56)
            ->and($economics->paybackYears)->toBe(6.0)
            ->and($economics->breakdown['status'])->toBe('complete')
            ->and($economics->breakdown['kwh'])
            ->toBe(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 4213.3, 'surplus' => 779.7])
            ->and($economics->breakdown['items'])->toBe([
                'energy' => 385.66, 'network_fee' => 154.27, 'network_losses_fee' => 77.13,
                'oie_fee' => 14.0, 'surplus_energy' => 77.97, 'discount' => 0.0, 'vat' => 132.52,
            ]);
    });

    // cases.tariffs_consumption_3000
    it('pays the deposit left at the end of March at the energy price only', function () {
        $economics = savings(annualConsumptionKwh: 3000.0);

        expect($economics->savingsYear)->toBe(693.58)
            ->and($economics->breakdown['items'])->toBe([
                'energy' => 245.66, 'network_fee' => 98.27, 'network_losses_fee' => 49.13,
                'oie_fee' => 0.0, 'surplus_energy' => 217.97, 'discount' => 0.0, 'vat' => 82.54,
            ])
            ->and($economics->breakdown['months'][2]['savings'])->toBe(257.51);
    });

    // cases.tariffs_consumption_0
    it('treats all production as surplus when consumption is zero', function () {
        $economics = savings(annualConsumptionKwh: 0.0);

        expect($economics->savingsYear)->toBe(463.64)
            ->and($economics->breakdown['kwh']['surplus'])->toBe(4993.0)
            ->and($economics->breakdown['items']['network_fee'])->toBe(0.0)
            ->and($economics->breakdown['items']['vat'])->toBe(0.0)
            ->and($economics->breakdown['items']['surplus_energy'])->toBe(463.64)
            ->and(array_column($economics->breakdown['months'], 'savings'))
            ->toBe([0.0, 0.0, 463.64, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    });

    // cases.tariffs_small_system, cases.tariffs_default, cases.tariffs_consumption_3000
    it('saves the OIE fee only on kWh above the free monthly amount', function () {
        $small = array_map(fn (float $kwh): float => $kwh * 0.2, EconomicsFixture::SHOWCASE_KWH_MONTH);

        expect(savings(kwp: 0.8, kwhYear: 998.6, kwhMonth: $small)->breakdown['items']['oie_fee'])->toBe(9.91)
            ->and(savings()->breakdown['items']['oie_fee'])->toBe(14.0)
            ->and(savings(annualConsumptionKwh: 3000.0)->breakdown['items']['oie_fee'])->toBe(0.0);
    });

    // cases.sunday_only_vt, cases.sunday_only_nt
    it('bills Sunday production at the lower tariff', function (array $prices, float $expected) {
        EconomicsFixture::setParameters([
            ...array_fill_keys(TariffSnapshot::PRICE_KEYS, 0.0), 'vat_rate' => 0.0, 'consumption_nt_share' => 0.142857, ...$prices,
        ]);

        expect(savings(kwp: 5.0, kwhYear: 8400.0, kwhMonth: array_fill(0, 12, 700.0), annualConsumptionKwh: 8400.0)->savingsYear)
            ->toBe($expected);
    })->with([
        'only the higher tariff' => [['energy_price_vt' => 0.10], 720.0],
        'only the lower tariff' => [['energy_price_nt' => 0.07], 84.0],
    ]);

    // cases.tariffs_discount_5000, cases.tariffs_discount_9000
    it('applies the larger discount only in months up to 500 kWh', function (float $consumption, float $discount, float $savingsYear) {
        EconomicsFixture::setParameters(EconomicsFixture::DISCOUNT);

        $economics = savings(annualConsumptionKwh: $consumption, hasDiscount: true);

        expect($economics->breakdown['items']['discount'])->toBe($discount)
            ->and($economics->savingsYear)->toBe($savingsYear)
            ->and($economics->breakdown['discount'])->toBe(['applied' => true, 'key' => 'discount_rate_a', 'rate' => 0.38]);
    })->with([
        'every month inside the band: smaller energy, smaller discount' => [5000.0, -146.55, 664.23],
        'above 500 kWh a month: solar brings months into the band' => [9000.0, 66.86, 1032.53],
    ]);

    // cases.tariffs_net_billing_20kwp
    it('credits net billing surplus every month below the energy price', function () {
        $fivefold = array_map(fn (float $kwh): float => $kwh * 5, EconomicsFixture::SHOWCASE_KWH_MONTH);

        $economics = savings(kwp: 20.0, kwhYear: 24965.0, kwhMonth: $fivefold, annualConsumptionKwh: 10000.0);

        expect($economics->breakdown['regime'])->toBe('net_billing')
            ->and($economics->breakdown['items']['surplus_energy'])->toBe(1408.95)
            ->and($economics->savingsYear)->toBe(3103.09);
    });

    // cases.validity_dec, cases.validity_nov
    it('uses prices valid when the system starts working', function (string $today, string $validOn, float $energy) {
        EconomicsFixture::setParameters(['energy_price_vt' => 0.20], validFrom: '2027-01-01', replaceHistory: false);
        $this->travelTo(CarbonImmutable::parse($today, 'Europe/Podgorica'));

        $economics = savings();

        expect($economics->breakdown['valid_on'])->toBe($validOn)
            ->and($economics->breakdown['items']['energy'])->toBe($energy);
    })->with([
        'assessed in December 2026' => ['2026-12-04 10:45', '2027-01-03', 735.66],
        'assessed in November 2026' => ['2026-11-01 10:00', '2026-12-01', 385.66],
    ]);

    // cases.tariffs_consumption_monthly
    it('uses the monthly consumption the user entered', function () {
        $economics = savings(
            annualConsumptionKwh: 4800.0,
            consumptionKwhMonth: [...array_fill(0, 6, 600.0), ...array_fill(0, 6, 200.0)],
        );

        expect($economics->savingsYear)->toBe(831.53)
            ->and($economics->breakdown['items']['oie_fee'])->toBe(18.0)
            ->and($economics->breakdown['months'][0]['savings'])->toBe(88.34)
            ->and($economics->breakdown['months'][6]['savings'])->toBe(32.91);
    });

    // cases.tariffs_default
    it('books each month its own savings and the deposit payout in March', function () {
        $months = savings()->breakdown['months'];

        expect($months[0]['savings'])->toBe(61.28)
            ->and($months[2]['savings'])->toBe(141.51)
            ->and($months[6]['savings'])->toBe(66.45)
            ->and(array_sum(array_column($months, 'savings')))->toEqualWithDelta(841.56, 0.05);
    });

    // cases.tariffs_zero_production
    it('has no payback without savings', function () {
        $economics = savings(kwhYear: 0.0, kwhMonth: array_fill(0, 12, 0.0));

        expect($economics->savingsYear)->toBe(0.0)
            ->and($economics->paybackYears)->toBeNull()
            ->and(array_column($economics->breakdown['months'], 'savings'))->toBe(array_fill(0, 12, 0.0));
    });
});
