<?php

use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\Consumption;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:45', 'Europe/Podgorica'));
    $this->seed(ParametersSeeder::class);
});

function annualKwh(Consumption $consumption, float $connectionKw = 11.0): ?float
{
    return app(ConsumptionConverter::class)->toAnnualKwh($consumption, $connectionKw);
}

it('passes yearly kWh through without reading tariffs', function () {
    expect(annualKwh(new Consumption('kwh_year', 5000.0, null)))->toBe(5000.0);
});

it('sums twelve monthly readings', function () {
    expect(annualKwh(new Consumption('kwh_monthly', null, array_fill(0, 12, 400.0))))->toBe(4800.0);
});

it('cannot convert a bill while a tariff has no value', function () {
    EconomicsFixture::setParameters(['energy_price_vt' => null], needsSource: true);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBeNull();
});

// converter_kwh_year.seed_50eur_11kw (tarife 2026, stepen do 16 kW 1,3832 €)
it('converts a bill with the seeded tariffs', function () {
    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBe(5195.2);
});

// converter_kwh_year.tariffs_*
it('converts a monthly bill with VAT, the fixed fee of the connection tier and the OIE threshold', function (float $bill, float $connectionKw, float $expected) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    expect(annualKwh(new Consumption('bill_monthly_eur', $bill, null), $connectionKw))->toBe($expected);
})->with([
    'above 300 kWh a month, tier up to 16 kW' => [50.0, 11.0, 3524.0],
    'above 300 kWh a month, tier up to 8 kW' => [50.0, 8.0, 3585.1],
    'below 300 kWh a month' => [20.0, 11.0, 1336.4],
    'bill smaller than VAT and the fixed fee' => [1.0, 11.0, 0.0],
]);

it('converts with tariffs that still need a source', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS, needsSource: true);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBe(3524.0);
});

it('cannot convert a bill for a connection above every tier', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null), 40.0))->toBeNull();
});

it('rejects malformed consumption', function (Consumption $consumption) {
    expect(fn () => annualKwh($consumption))->toThrow(InvalidArgumentException::class);
})->with([
    'unknown kind' => fn () => new Consumption('kwh_week', 10.0, null),
    'yearly without value' => fn () => new Consumption('kwh_year', null, null),
    'negative yearly' => fn () => new Consumption('kwh_year', -1.0, null),
    'eleven months' => fn () => new Consumption('kwh_monthly', null, array_fill(0, 11, 400.0)),
    'missing month' => fn () => new Consumption('kwh_monthly', null, [...array_fill(0, 11, 400.0), null]),
    'negative month' => fn () => new Consumption('kwh_monthly', null, [...array_fill(0, 11, 400.0), -1.0]),
    'negative bill' => fn () => new Consumption('bill_monthly_eur', -5.0, null),
]);
