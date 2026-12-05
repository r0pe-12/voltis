<?php

use App\Support\ImportBbox;

it('reads one import box', function (): void {
    config(['voltis.import_bbox' => '18.43,41.85,20.36,43.56']);

    expect(ImportBbox::boxes())->toBe([['xmin' => 18.43, 'ymin' => 41.85, 'xmax' => 20.36, 'ymax' => 43.56]])
        ->and(ImportBbox::contains(42.43226, 19.27724))->toBeTrue();
});

it('reads several import boxes', function (): void {
    config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52;18.90,42.72,19.00,42.84']);

    expect(ImportBbox::boxes())->toHaveCount(2)
        ->and(ImportBbox::contains(42.78, 18.95))->toBeTrue()
        ->and(ImportBbox::contains(42.0683, 19.5126))->toBeFalse();
});

it('rejects an empty or malformed import box', function (string $importBbox): void {
    config(['voltis.import_bbox' => $importBbox]);

    expect(fn () => ImportBbox::boxes())->toThrow(InvalidArgumentException::class)
        ->and(ImportBbox::contains(42.43226, 19.27724))->toBeFalse();
})->with([
    'empty' => [''],
    'three numbers' => ['19.18,42.38,19.32'],
    'broken second box' => ['19.18,42.38,19.32,42.52;oops'],
]);
