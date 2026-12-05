<?php

use App\Exceptions\MissingParameter;
use App\Support\Parameters;
use App\Support\ParameterValue;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:00:00'));
});

it('returns a parameter that still needs a source', function (): void {
    DB::table('parameters')->insert([
        'key' => 'price_per_kwp', 'valid_from' => '2026-01-01', 'value' => 1000, 'unit' => 'EUR/kWp',
        'source_label' => 'Testna cijena', 'needs_source' => true,
    ]);

    $parameter = app(Parameters::class)->get('price_per_kwp');

    expect($parameter)->toBeInstanceOf(ParameterValue::class)
        ->and($parameter->value)->toBe(1000.0)
        ->and($parameter->needsSource)->toBeTrue();
});

it('returns null for a parameter without a value', function (): void {
    DB::table('parameters')->insert([
        'key' => 'energy_price_vt', 'valid_from' => '2026-01-01', 'value' => null, 'unit' => 'EUR/kWh',
        'source_label' => 'Nepotvrđeno', 'needs_source' => true,
    ]);

    expect(app(Parameters::class)->value('energy_price_vt'))->toBeNull();
});

it('throws for a parameter that does not exist', function (): void {
    expect(fn () => app(Parameters::class)->get('nepostoji'))->toThrow(MissingParameter::class);
});

it('skips a row whose validity has ended', function (): void {
    DB::table('parameters')->insert([
        ['key' => 'oie_fee', 'valid_from' => '2026-01-01', 'valid_to' => null, 'value' => 0.004, 'unit' => 'EUR/kWh', 'source_label' => 'Test', 'needs_source' => false],
        ['key' => 'oie_fee', 'valid_from' => '2026-06-01', 'valid_to' => '2026-09-30', 'value' => 0.009, 'unit' => 'EUR/kWh', 'source_label' => 'Test', 'needs_source' => false],
    ]);
    $parameters = app(Parameters::class);

    $today = $parameters->get('oie_fee');
    $lastValidDay = $parameters->get('oie_fee', CarbonImmutable::parse('2026-09-30'));

    expect($today->value)->toBe(0.004)
        ->and($lastValidDay->value)->toBe(0.009);
});

it('picks the valid row with the latest start', function (): void {
    DB::table('parameters')->insert([
        ['key' => 'network_fee_vt', 'valid_from' => '2026-01-01', 'valid_to' => null, 'value' => 0.04, 'unit' => 'EUR/kWh', 'source_label' => 'Test 2026', 'needs_source' => false],
        ['key' => 'network_fee_vt', 'valid_from' => '2027-01-01', 'valid_to' => null, 'value' => 0.03, 'unit' => 'EUR/kWh', 'source_label' => 'Test 2027', 'needs_source' => false],
    ]);
    $parameters = app(Parameters::class);

    $in2027 = $parameters->get('network_fee_vt', CarbonImmutable::parse('2027-01-03'));
    $in2026 = $parameters->get('network_fee_vt', CarbonImmutable::parse('2026-12-04'));
    $all = $parameters->all();

    expect($in2027->value)->toBe(0.03)
        ->and($in2027->validFrom)->toBe('2027-01-01')
        ->and($in2026->value)->toBe(0.04)
        ->and($in2026->validFrom)->toBe('2026-01-01');
    expect($all->where('key', 'network_fee_vt'))->toHaveCount(1)
        ->and($all->firstWhere('key', 'network_fee_vt')->value)->toBe(0.04);
});

it('keeps the cached rows until the voltis.parameters cache key is forgotten', function (): void {
    DB::table('parameters')->insert([
        'key' => 'oie_fee', 'valid_from' => '2026-01-01', 'value' => 0.004, 'unit' => 'EUR/kWh',
        'source_label' => 'Test', 'needs_source' => false,
    ]);
    $parameters = app(Parameters::class);

    $beforeChange = $parameters->get('oie_fee');
    DB::table('parameters')->where('key', 'oie_fee')->update(['value' => 0.009]);
    $cached = $parameters->get('oie_fee');
    Cache::forget('voltis.parameters');
    $afterForget = $parameters->get('oie_fee');

    expect($beforeChange->value)->toBe(0.004)
        ->and($cached->value)->toBe(0.004)
        ->and($afterForget->value)->toBe(0.009);
});
