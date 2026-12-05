<?php

use App\Support\GridCell;

it('names the weather cell around a point by its centre', function (float $lat, float $lng, string $cell): void {
    expect(GridCell::forPoint($lat, $lng))->toBe($cell);
})->with([
    'Podgorica centre' => [42.4411, 19.2636, '42.4375_19.2625'],
    'showcase roof 2090/144' => [42.43226, 19.27724, '42.4375_19.2875'],
    'point on the lower cell edge' => [42.425, 19.25, '42.4375_19.2625'],
]);

it('returns the centre of a cell', function (): void {
    expect(GridCell::center('42.4375_19.2875'))->toBe(['lat' => 42.4375, 'lng' => 19.2875]);
});
