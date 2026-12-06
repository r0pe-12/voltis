<?php

use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
});

it('lists every current parameter with its source', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:00', config('voltis.timezone')));

    $response = $this->getJson(route('api.parameters'));

    $response->assertOk();
    $items = collect($response->json('parameters'));
    $keys = $items->pluck('key')->all();
    $sortedKeys = $keys;
    sort($sortedKeys, SORT_STRING);

    expect($items)->toHaveCount(DB::table('parameters')->distinct()->count('key'))
        ->and(array_unique($keys))->toHaveCount(count($keys))
        ->and($keys)->toBe($sortedKeys)
        ->and($keys[0])->toBe('albedo');

    $systemLoss = $items->firstWhere('key', 'system_loss');
    expect($systemLoss['value'])->toEqual(0.14)
        ->and($systemLoss['unit'])->toBe('fraction')
        ->and($systemLoss['source']['needs_source'])->toBeFalse()
        ->and($systemLoss['source']['label'])->toBeString()->not->toBeEmpty();

    $pricePerKwp = $items->firstWhere('key', 'price_per_kwp');
    expect($pricePerKwp['value'])->toEqual(1300)
        ->and($pricePerKwp['source']['needs_source'])->toBeFalse();

    $energyPriceVt = $items->firstWhere('key', 'energy_price_vt');
    expect($energyPriceVt['value'])->toEqual(0.052424)
        ->and($energyPriceVt['source']['url'])->toBe('https://www.epcg.com/cijene')
        ->and($energyPriceVt['source']['needs_source'])->toBeFalse();

    $assumedBuildingHeight = $items->firstWhere('key', 'assumed_building_height');
    expect($assumedBuildingHeight['value'])->toEqual(6)
        ->and($assumedBuildingHeight['source']['needs_source'])->toBeTrue()
        ->and($items->where('source.needs_source', true)->pluck('key')->all())->toBe(['assumed_building_height']);

    expect($items->firstWhere('key', 'network_losses_fee_vt')['value'])->toEqual(0.01913)
        ->and($items->firstWhere('key', 'network_losses_fee_nt')['value'])->toEqual(0.009565)
        ->and($keys)->not->toContain('network_losses_fee');

    foreach ($items as $item) {
        expect(array_keys($item))->toEqualCanonicalizing(['key', 'value', 'unit', 'valid_from', 'valid_to', 'source'])
            ->and(array_keys($item['source']))->toEqualCanonicalizing(['label', 'url', 'date', 'needs_source']);
    }
});

it('returns only the value valid today', function (string $localNow, float $networkFeeVt, string $networkFeeVtValidFrom): void {
    DB::table('parameters')->insert([
        'key' => 'price_per_kwp', 'valid_from' => '2025-01-01', 'valid_to' => '2025-12-31', 'value' => 1200, 'unit' => 'EUR/kWp',
        'source_label' => 'stara cijena', 'needs_source' => false,
    ]);
    $this->travelTo(CarbonImmutable::parse($localNow, config('voltis.timezone')));

    $response = $this->getJson(route('api.parameters'));

    $response->assertOk();
    $items = collect($response->json('parameters'));
    $pricesPerKwp = $items->where('key', 'price_per_kwp');
    $networkFeesVt = $items->where('key', 'network_fee_vt');

    expect($items)->toHaveCount(46)
        ->and($pricesPerKwp)->toHaveCount(1)
        ->and($pricesPerKwp->first()['value'])->toEqual(1300)
        ->and($networkFeesVt)->toHaveCount(1)
        ->and($networkFeesVt->first()['value'])->toEqual($networkFeeVt)
        ->and($networkFeesVt->first()['valid_from'])->toBe($networkFeeVtValidFrom);
})->with([
    'on 2026-12-04' => ['2026-12-04 10:00', 0.039178, '2026-01-01'],
    'on 2027-01-03' => ['2027-01-03 10:00', 0.034534, '2027-01-01'],
    'half an hour into 2027-01-01 in Podgorica' => ['2027-01-01 00:30', 0.034534, '2027-01-01'],
]);

it('is public', function (): void {
    $this->assertGuest();

    $response = $this->getJson(route('api.parameters'));

    $response->assertOk();
});
