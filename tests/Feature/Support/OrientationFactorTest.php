<?php

use App\Exceptions\MissingParameter;
use App\Support\OrientationFactor;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:00:00'));

    $yields = [
        'optimum' => 1411,
        'south_30' => 1402,
        'southeast_30' => 1325,
        'southwest_30' => 1314,
        'east_30' => 1123,
        'west_30' => 1109,
        'north_30' => 767,
        'flat_0' => 1185,
    ];

    DB::table('parameters')->insert(array_map(fn (string $suffix, int $value): array => [
        'key' => "orientation_yield_{$suffix}",
        'valid_from' => '2026-01-01',
        'value' => $value,
        'unit' => 'kWh/kWp',
        'source_label' => 'SPEC §6.1',
        'needs_source' => false,
    ], array_keys($yields), $yields));
});

it('scales the yield of an aspect to the optimum', function (float $aspectDeg, float $factor): void {
    expect(app(OrientationFactor::class)->forAspect($aspectDeg))->toEqualWithDelta($factor, 1e-6);
})->with([
    'south' => [0, 1402 / 1411],
    'southeast' => [-45, 1325 / 1411],
    'between south and southwest' => [22.5, 1358 / 1411],
    'west' => [90, 1109 / 1411],
    'between west and north' => [135, (1109 + 767) / 2 / 1411],
    'north from the east side' => [-180, 767 / 1411],
    'north' => [180, 767 / 1411],
    'north after a full turn' => [540, 767 / 1411],
]);

it('takes the better slope of a gable roof', function (float $ridgeBearingDeg, float $factor): void {
    expect(app(OrientationFactor::class)->forRidge($ridgeBearingDeg))->toEqualWithDelta($factor, 1e-6);
})->with([
    'roof 2090/144 (southwest slope, aspect 54.4, about 0.900905)' => [144.4, (1314 - 205 * 9.4 / 45) / 1411],
    'roof 2090/144, ridge drawn the other way' => [324.4, (1314 - 205 * 9.4 / 45) / 1411],
    'east-west ridge faces south' => [90, 1402 / 1411],
    'north-south ridge faces east, better than west' => [0, 1123 / 1411],
    'north-south ridge drawn the other way' => [180, 1123 / 1411],
]);

it('returns null when a yield has no value', function (): void {
    DB::table('parameters')->where('key', 'orientation_yield_west_30')->update(['value' => null]);

    expect(app(OrientationFactor::class)->forAspect(60))->toBeNull();
});

it('throws when the optimum yield is missing', function (): void {
    DB::table('parameters')->where('key', 'orientation_yield_optimum')->delete();

    expect(fn () => app(OrientationFactor::class)->forAspect(0))->toThrow(MissingParameter::class);
});
