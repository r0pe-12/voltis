<?php

use App\Support\Aspect;

it('turns an aspect into a compass bearing', function (float $aspect, float $compass): void {
    expect(Aspect::toCompass($aspect))->toBe($compass);
})->with([
    'south' => [0, 180.0],
    'east' => [-90, 90.0],
    'west' => [90, 270.0],
    'north' => [180, 0.0],
    'north from the east side' => [-180, 0.0],
]);

it('turns a compass bearing into an aspect', function (): void {
    expect(Aspect::fromCompass(234.4))->toEqualWithDelta(54.4, 1e-9)
        ->and(Aspect::fromCompass(0))->toBe(180.0);
});

it('never returns negative zero', function (): void {
    expect(json_encode(Aspect::toCompass(-540)))->toBe('0')
        ->and(json_encode(Aspect::fromCompass(-180)))->toBe('0');
});

it('names the side of the world an aspect faces', function (float $aspect, string $label): void {
    expect(Aspect::label($aspect))->toBe($label);
})->with([
    'southwest' => [54, 'jugozapad'],
    'south' => [-2, 'jug'],
    'east' => [-90, 'istok'],
    'north' => [180, 'sjever'],
]);
