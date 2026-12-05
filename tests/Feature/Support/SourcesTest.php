<?php

use App\Support\Sources;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:00:00'));

    DB::table('parameters')->insert([
        'key' => 'price_per_kwp', 'valid_from' => '2026-01-01', 'value' => 1000, 'unit' => 'EUR/kWp',
        'source_label' => 'Testna cijena', 'needs_source' => true,
    ]);
});

it('marks a parameter source that still needs confirmation', function (): void {
    $info = Sources::info('param:price_per_kwp');

    expect($info['needs_source'])->toBeTrue();
});

it('collects the sources of several keys', function (): void {
    $sources = Sources::collect(['pvgis', 'param:price_per_kwp']);

    expect($sources)->toHaveCount(2)
        ->toHaveKeys(['pvgis', 'param:price_per_kwp']);
});

it('describes every fixed source', function (string $src): void {
    $info = Sources::info($src);

    expect(array_keys($info))->toBe(['label', 'url', 'date', 'needs_source'])
        ->and($info['label'])->toBeString()->not->toBeEmpty()
        ->and($info['needs_source'])->toBeFalse();
})->with([
    'pvgis', 'open-meteo-forecast', 'open-meteo-satellite', 'overture', 'emapa', 'nominatim', 'osm',
    'voltis', 'user', 'rules', 'law:oie', 'law:153-dev', 'law:izgradnja',
]);
