<?php

use App\Support\Horizon;

it('turns the PVGIS horizon profile into 36 directions from north', function (): void {
    $pvgisHorizon = json_decode((string) file_get_contents(base_path('docs/design/data/raw/pvgis_horizon.json')), true);
    $realData = json_decode((string) file_get_contents(base_path('docs/design/data/real-data.json')), true);

    $horizon = Horizon::fromPvgisProfile($pvgisHorizon['outputs']['horizon_profile']);

    expect($horizon)->toBe($realData['horizon']['terrain_36_from_north_cw'])
        ->and($horizon[0])->toBe(3.8)
        ->and($horizon[8])->toBe(5.3);
});

it('combines terrain and buildings by the higher value per direction', function (): void {
    $terrain = [1.0, 2.0, ...array_fill(0, 34, 1.5)];
    $buildings = [3.0, 0.0, ...array_fill(0, 34, 0.0)];

    $combined = Horizon::combine($terrain, $buildings);

    expect($combined)->toBe([3.0, 2.0, ...array_fill(0, 34, 1.5)])
        ->and(Horizon::combine($terrain, null))->toBe($terrain);
});

it('hashes equal horizons to the same value', function (): void {
    $horizon = [3.8, 4.1, ...array_fill(0, 34, 2.0)];

    $hash = Horizon::hash($horizon);

    expect($hash)->toBe(Horizon::hash([3.8, 4.1, ...array_fill(0, 34, 2.0)]))
        ->and($hash)->not->toBe(Horizon::hash([3.8, 4.2, ...array_fill(0, 34, 2.0)]));
});

it('hashes a horizon rounded to negative zero like one with zero', function (): void {
    expect(Horizon::hash([-0.04, ...array_fill(0, 35, 2.0)]))
        ->toBe(Horizon::hash([0.0, ...array_fill(0, 35, 2.0)]));
});
