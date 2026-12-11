<?php

use App\Exceptions\MissingParameter;
use App\Services\Rules\RuleThresholds;
use App\Support\Parameters;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
    $this->travelTo('2026-12-04');
});

it('reads the legal thresholds from parameters', function (): void {
    $thresholds = RuleThresholds::fromParameters(app(Parameters::class));

    expect($thresholds->simplifiedMaxKw)->toBe(16.0)
        ->and($thresholds->prosumerMaxKw)->toBe(50.0)
        ->and($thresholds->netBillingDiscount)->toBe(0.05)
        ->and($thresholds->cedisDecisionDays)->toBe(30)
        ->and($thresholds->discountRateA)->toBe(0.38)
        ->and($thresholds->discountRateB)->toBe(0.215)
        ->and($thresholds->discountRatesNeedSource)->toBeFalse();

    DB::table('parameters')->where('key', 'discount_rate_b')->update(['needs_source' => true]);
    Cache::forget('voltis.parameters');

    expect(RuleThresholds::fromParameters(app(Parameters::class))->discountRatesNeedSource)->toBeTrue();
});

it('fails loudly when a threshold is missing', function (): void {
    DB::table('parameters')->where('key', 'simplified_max_kw')->delete();
    Cache::forget('voltis.parameters');

    expect(fn () => RuleThresholds::fromParameters(app(Parameters::class)))
        ->toThrow(function (MissingParameter $e): void {
            expect($e->key)->toBe('simplified_max_kw');
        });
});

it('treats a threshold without a value as missing', function (): void {
    DB::table('parameters')->where('key', 'prosumer_max_kw')->update(['value' => null]);
    Cache::forget('voltis.parameters');

    expect(fn () => RuleThresholds::fromParameters(app(Parameters::class)))
        ->toThrow(function (MissingParameter $e): void {
            expect($e->key)->toBe('prosumer_max_kw');
        });
});

it('allows unknown discount rates', function (): void {
    DB::table('parameters')->where('key', 'discount_rate_a')->update(['value' => null, 'needs_source' => true]);
    Cache::forget('voltis.parameters');

    $thresholds = RuleThresholds::fromParameters(app(Parameters::class));

    expect($thresholds->discountRateA)->toBeNull()
        ->and($thresholds->discountRateB)->toBe(0.215)
        ->and($thresholds->discountRatesNeedSource)->toBeTrue();
});
