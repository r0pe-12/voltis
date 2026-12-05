<?php

use App\Contracts\Co2Calculator;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

// economics_reference.py: co2_kg_year_showcase (4.994 × 0,739 = 3.690,6)
it('multiplies yearly production by the IFI factor only', function () {
    $result = app(Co2Calculator::class)->calculate(4994.0);

    expect($result->ifi)->toBe(3691.0)
        ->and($result->gridLow)->toBeNull()
        ->and($result->gridHigh)->toBeNull();
});

it('returns null when the factor has no value', function () {
    EconomicsFixture::setParameters(['emission_factor_ifi' => null], needsSource: true);

    expect(app(Co2Calculator::class)->calculate(4994.0)->ifi)->toBeNull();
});

it('gives zero for zero production', function () {
    expect(app(Co2Calculator::class)->calculate(0.0)->ifi)->toBe(0.0);
});

it('rejects negative production', function () {
    expect(fn () => app(Co2Calculator::class)->calculate(-1.0))->toThrow(InvalidArgumentException::class);
});
