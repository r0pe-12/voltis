<?php

use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:45', 'Europe/Podgorica'));
    $this->seed(ParametersSeeder::class);
});

$priceKeys = [
    'energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt',
    'network_losses_fee_vt', 'network_losses_fee_nt', 'oie_fee',
];

// economics_reference.py: cases.showcase_awaiting
it('prices the showcase system and waits for tariffs without a value', function () use ($priceKeys) {
    EconomicsFixture::setParameters(array_fill_keys([...$priceKeys, 'vat_rate'], null), needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->investment)->toBe(5070.0)
        ->and($economics->savingsYear)->toBeNull()
        ->and($economics->paybackYears)->toBeNull()
        ->and($economics->breakdown)->toMatchArray([
            'regime' => 'net_metering',
            'status' => 'awaiting_tariffs',
            'valid_on' => '2027-01-03',
            'unconfirmed' => [...$priceKeys, 'vat_rate'],
            'nt_share' => 0.142857,
            'kwh' => ['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 3913.3, 'surplus' => 1079.7],
            'discount' => ['applied' => false, 'key' => null, 'rate' => null],
        ])
        ->and($economics->breakdown['items'])->toHaveKeys(['energy', 'network_fee', 'network_losses_fee', 'oie_fee', 'surplus_energy', 'discount', 'vat'])
        ->and($economics->breakdown['items'])->each->toBeNull()
        ->and($economics->breakdown['months'])->toHaveCount(12)
        ->and($economics->breakdown['months'][6])->toBe(['month' => 7, 'kwh' => 620.0, 'savings' => null])
        ->and($economics->sourceKeys)->toBe([
            'param:price_per_kwp', 'param:simplified_max_kw', 'param:prosumer_max_kw', 'param:cedis_decision_days',
            'param:nt_share_sunday', 'param:consumption_nt_share', 'param:energy_price_vt', 'param:energy_price_nt',
            'param:network_fee_vt', 'param:network_fee_nt', 'param:network_losses_fee_vt', 'param:network_losses_fee_nt',
            'param:oie_fee', 'param:oie_free_kwh_month', 'param:vat_rate', 'voltis',
        ]);
});

it('hides savings while a parameter with a value still needs a source', function () use ($priceKeys) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS, needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->savingsYear)->toBeNull()
        ->and($economics->investment)->toBe(5070.0)
        ->and($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe(['consumption_nt_share', ...$priceKeys, 'oie_free_kwh_month', 'vat_rate']);
});

it('uses the price per kWp the user entered', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(pricePerKwpOverride: 1200.0));

    expect($economics->investment)->toBe(4680.0)
        ->and($economics->sourceKeys[0])->toBe('user')
        ->and($economics->sourceKeys)->not->toContain('param:price_per_kwp');
});

it('has no investment when the price per kWp has no value', function () {
    EconomicsFixture::setParameters(['price_per_kwp' => null], needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->investment)->toBeNull()->and($economics->paybackYears)->toBeNull();
});

it('picks the regime from the installed power', function (float $kwp, string $regime, string $status) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: $kwp));

    expect($economics->breakdown['regime'])->toBe($regime)
        ->and($economics->breakdown['status'])->toBe($status);
})->with([
    [16.0, 'net_metering', 'complete'],
    [16.01, 'net_billing', 'complete'],
    [50.0, 'net_billing', 'complete'],
    [50.01, 'out_of_scope', 'out_of_scope'],
]);

// cases.out_of_scope_kwh
it('has no savings out of scope and keeps a yearly kWh balance', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: 50.01));

    expect($economics->savingsYear)->toBeNull()->and($economics->paybackYears)->toBeNull()
        ->and($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 4994.0, 'surplus' => 0.0]);
});

// cases.seed_consumption_3000_kwh
it('splits production by tariff and month into self-covered and surplus', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(annualConsumptionKwh: 3000.0));

    expect($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 3000.0, 'self_covered' => 2633.3, 'surplus' => 2359.7]);
});

it('requires discount and net billing parameters when they apply', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);
    EconomicsFixture::setParameters(EconomicsFixture::DISCOUNT, needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: 20.0, hasDiscount: true));

    expect($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe(['discount_rate_a', 'discount_rate_b', 'discount_max_kwh_period'])
        ->and($economics->breakdown['discount'])->toBe(['applied' => true, 'key' => 'discount_rate_a', 'rate' => 0.38])
        ->and(array_slice($economics->sourceKeys, -5))->toBe([
            'param:net_billing_discount', 'param:discount_rate_a', 'param:discount_rate_b',
            'param:discount_max_kwh_period', 'voltis',
        ]);
});

it('rejects impossible input', function (EconomicsInput $input) {
    expect(fn () => app(SavingsCalculator::class)->calculate($input))->toThrow(InvalidArgumentException::class);
})->with([
    'eleven months' => fn () => EconomicsFixture::input(kwhMonth: array_fill(0, 11, 400.0)),
    'negative power' => fn () => EconomicsFixture::input(kwp: -1.0),
    'negative production' => fn () => EconomicsFixture::input(kwhYear: -1.0),
    'negative consumption' => fn () => EconomicsFixture::input(annualConsumptionKwh: -1.0),
    'zero user price' => fn () => EconomicsFixture::input(pricePerKwpOverride: 0.0),
    'eleven consumption months' => fn () => EconomicsFixture::input(consumptionKwhMonth: array_fill(0, 11, 400.0)),
    'negative consumption month' => fn () => EconomicsFixture::input(consumptionKwhMonth: [...array_fill(0, 11, 400.0), -1.0]),
]);
