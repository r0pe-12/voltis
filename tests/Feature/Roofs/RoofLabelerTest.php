<?php

use App\Services\SavedRoofs\RoofLabeler;
use Tests\Feature\Roofs\RoofsFixtures;

/**
 * A saved roof is named after what lies under it: the eMapa parcel, else the
 * eMapa building, else the nearest address within 50 m, else "Krov {n}".
 * The point is the middle of roof 2090/144 (42.43226 / 19.27724).
 */
it('names the roof after the eMapa parcel', function (): void {
    RoofsFixtures::insertParcel(1, '2090/144', 'Podgorica', RoofsFixtures::outline());

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Parcela 2090/144, Podgorica');
});

it('names the roof after the eMapa building when there is no parcel', function (): void {
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::outline());

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Parcela 2090/144, Podgorica');
});

it('names the roof after the nearest address within 50 m', function (): void {
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', 42.431993, 19.277539);
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 15', 'Podgorica', 'Aerodromska', '15', 42.4340, 19.2772);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Aerodromska 22, Podgorica');
});

it('falls back to a numbered roof', function (): void {
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 15', 'Podgorica', 'Aerodromska', '15', 42.4340, 19.2772);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 2))->toBe('Krov 2');
});

// Stricter checks beyond the plan's list: the order of the rules and the
// address forms the plan names (no house number, street named like the place).

it('prefers the parcel over the eMapa building and the address', function (): void {
    RoofsFixtures::insertParcel(1, '2090/145', 'Podgorica', RoofsFixtures::outline());
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::outline());
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', 42.431993, 19.277539);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Parcela 2090/145, Podgorica');
});

it('prefers the eMapa building over the address', function (): void {
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::outline());
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', 42.431993, 19.277539);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Parcela 2090/144, Podgorica');
});

it('ignores a parcel that does not contain the roof', function (): void {
    RoofsFixtures::insertParcel(1, '2090/145', 'Podgorica', RoofsFixtures::squareAwayFromTheRoof());

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 3))->toBe('Krov 3');
});

it('names the roof after an address just inside 50 m in any direction', function (float $lat, float $lng): void {
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', $lat, $lng);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Aerodromska 22, Podgorica');
})->with([
    '45 m east' => [42.43226, 19.27779],
    '44 m north' => [42.43266, 19.27724],
]);

it('ignores an address just beyond 50 m', function (float $lat, float $lng): void {
    RoofsFixtures::insertAddress('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', $lat, $lng);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Krov 1');
})->with([
    '54 m east' => [42.43226, 19.2779],
    '56 m north' => [42.43276, 19.27724],
]);

it('names an address without a house number by its street', function (): void {
    RoofsFixtures::insertAddress('Podgorica, Aerodromska', 'Podgorica', 'Aerodromska', null, 42.431993, 19.277539);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Aerodromska, Podgorica');
});

it('does not repeat a street named like its settlement', function (): void {
    RoofsFixtures::insertAddress('Donja Gorica 7', 'Donja Gorica', 'Donja Gorica', '7', 42.431993, 19.277539);

    expect(app(RoofLabeler::class)->label(RoofsFixtures::ROOF_LAT, RoofsFixtures::ROOF_LNG, 1))->toBe('Donja Gorica 7');
});
