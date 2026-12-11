<?php

use App\Services\Roof\RidgeOrientation;

it('picks the slope closer to south', function (float $ridge, float $aspect): void {
    expect(RidgeOrientation::aspectFromRidge($ridge))->toBe($aspect);
})->with([
    'showcase 2090/144, oriented envelope' => [145.0, 55.0],
    'showcase 2090/144, real-data.json' => [144.4, 54.0],
    'east-west ridge' => [90.0, 0.0],
    'north-south ridge breaks the tie to the east' => [0.0, -90.0],
    'north-south ridge, other end' => [180.0, -90.0],
    'almost north-south' => [179.96, -90.0],
    'rotated 30°' => [30.0, -60.0],
    'rotated 120°' => [120.0, 30.0],
    'rotated 150°' => [150.0, 60.0],
    'Overture bearing past 180°' => [280.0, 10.0],
    'negative bearing' => [-35.0, 55.0],
]);

it('normalizes the ridge bearing into [0, 180)', function (): void {
    expect(RidgeOrientation::normalizeRidge(280.0))->toBe(100.0)
        ->and(RidgeOrientation::normalizeRidge(-35.0))->toBe(145.0)
        ->and(RidgeOrientation::normalizeRidge(179.96))->toBe(0.0)
        ->and(RidgeOrientation::normalizeRidge(360.0))->toBe(0.0);
});

it('returns the compass of the chosen slope', function (): void {
    expect(RidgeOrientation::slopeCompass(145.0))->toBe(235.0)
        ->and(RidgeOrientation::slopeCompass(0.0))->toBe(90.0);
});

it('rounds the ridge to a tenth of a degree before the final reduction', function (float $bearing, float $ridge): void {
    expect(RidgeOrientation::normalizeRidge($bearing))->toBe($ridge);
})->with([
    'rounds down' => [179.94, 179.9],
    'rounds up within the range' => [144.36, 144.4],
    'tiny negative bearing' => [-1.0E-14, 0.0],
    'bearing past 540°' => [559.96, 20.0],
    'several turns below zero' => [-719.96, 0.0],
    'half-way past 180° rounds up like its twin 90.45' => [270.45, 90.5],
    'half-way just past 180° rounds up like its twin 0.35' => [180.35, 0.4],
    'half-way below zero rounds up like its twin 90.45' => [-89.55, 90.5],
]);

it('treats bearings 180° apart as the same ridge, also at half-way hundredths', function (): void {
    $mismatches = [];

    foreach (range(0, 17999) as $hundredths) {
        $ridge = RidgeOrientation::normalizeRidge($hundredths / 100.0);
        $aspect = RidgeOrientation::aspectFromRidge($hundredths / 100.0);

        foreach ([-36000, -18000, 18000, 36000, 54000] as $offset) {
            $bearing = ($hundredths + $offset) / 100.0;

            if (RidgeOrientation::normalizeRidge($bearing) !== $ridge
                || RidgeOrientation::aspectFromRidge($bearing) !== $aspect) {
                $mismatches[] = $bearing;
            }
        }
    }

    expect($mismatches)->toBe([])
        ->and(RidgeOrientation::aspectFromRidge(270.45))->toBe(1.0)
        ->and(RidgeOrientation::aspectFromRidge(90.45))->toBe(1.0);
});

it('picks the slope for any ridge range, the east one on a tie', function (float $ridge, float $compass): void {
    expect(RidgeOrientation::slopeCompass($ridge))->toBe($compass);
})->with([
    'east-west ridge faces south' => [90.0, 180.0],
    'north-south ridge from the other end' => [180.0, 90.0],
    'north-south ridge, full turn' => [360.0, 90.0],
    'negative ridge' => [-35.0, 235.0],
    'ridge past 180°' => [280.0, 190.0],
]);

it('never returns negative zero', function (): void {
    expect((string) RidgeOrientation::aspectFromRidge(89.6))->toBe('0')
        ->and((string) RidgeOrientation::aspectFromRidge(90.4))->toBe('0')
        ->and((string) RidgeOrientation::normalizeRidge(-180.0))->toBe('0')
        ->and((string) RidgeOrientation::normalizeRidge(-0.0))->toBe('0')
        ->and((string) RidgeOrientation::normalizeRidge(-1.0E-14))->toBe('0');
});

it('keeps the aspect in whole degrees between -90 and 90', function (): void {
    foreach (range(-360.0, 360.0, 0.1) as $ridge) {
        $aspect = RidgeOrientation::aspectFromRidge($ridge);

        expect($aspect)->toBeFloat()
            ->toBeGreaterThanOrEqual(-90.0)
            ->toBeLessThanOrEqual(90.0)
            ->and(fmod($aspect, 1.0) == 0.0)->toBeTrue();
    }
});

it('rejects a bearing that is not a finite number', function (Closure $call): void {
    $call();
})->throws(InvalidArgumentException::class)->with([
    'NaN ridge' => [fn () => RidgeOrientation::normalizeRidge(NAN)],
    'infinite ridge' => [fn () => RidgeOrientation::normalizeRidge(INF)],
    'NaN slope' => [fn () => RidgeOrientation::slopeCompass(NAN)],
    'infinite aspect' => [fn () => RidgeOrientation::aspectFromRidge(-INF)],
]);
