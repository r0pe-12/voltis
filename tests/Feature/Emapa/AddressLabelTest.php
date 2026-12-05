<?php

use App\Services\Sources\Emapa\AddressLabel;

it('splits an eMapa address label', function (string $label, ?string $number, array $expected) {
    expect(AddressLabel::parse($label, $number))->toBe($expected);
})->with([
    'naselje, ulica broj' => ['Podgorica, Ulica Komunica Botun 45', '45', ['settlement' => 'Podgorica', 'street' => 'Ulica Komunica Botun', 'house_no' => '45']],
    'broj sa zarezom' => ['Bar, Ronkulska ulica 6,8', '6,8', ['settlement' => 'Bar', 'street' => 'Ronkulska ulica', 'house_no' => '6,8']],
    'selo bez zareza' => ['Babljak 74', '74', ['settlement' => 'Babljak', 'street' => 'Babljak', 'house_no' => '74']],
    'objekat bez broja' => ['Željeznička stanica, Kolašin', null, ['settlement' => 'Kolašin', 'street' => 'Željeznička stanica', 'house_no' => null]],
    'trg bez broja' => ['Trg Nezavisnosti, Podgorica', null, ['settlement' => 'Podgorica', 'street' => 'Trg Nezavisnosti', 'house_no' => null]],
    'prazan broj' => ['Pošta, Kolašin', '  ', ['settlement' => 'Kolašin', 'street' => 'Pošta', 'house_no' => null]],
    'samo broj' => ['Bar, 209', '209', ['settlement' => 'Bar', 'street' => 'Bar', 'house_no' => '209']],
    'bb i dva zareza' => ['Bar, Zelen, Donja Brca bb', 'bb', ['settlement' => 'Bar', 'street' => 'Zelen, Donja Brca', 'house_no' => 'bb']],
]);

it('applies the parsing rules to less common labels', function (string $label, ?string $number, array $expected) {
    expect(AddressLabel::parse($label, $number))->toBe($expected);
})->with([
    'razmaci oko oznake i broja' => ['  Podgorica, Ulica Komunica Botun 45  ', ' 45 ', ['settlement' => 'Podgorica', 'street' => 'Ulica Komunica Botun', 'house_no' => '45']],
    'broj nula' => ['Bar, Ulica 0', '0', ['settlement' => 'Bar', 'street' => 'Ulica', 'house_no' => '0']],
    'broj nije na kraju' => ['Kolašin, Trg 12', '7', ['settlement' => 'Kolašin', 'street' => 'Trg 12', 'house_no' => '7']],
    'broj unutar oznake, ne na kraju' => ['Kolašin, Trg 12', '1', ['settlement' => 'Kolašin', 'street' => 'Trg 12', 'house_no' => '1']],
    'broj i u imenu ulice' => ['Bar, Ulica 17 17', '17', ['settlement' => 'Bar', 'street' => 'Ulica 17', 'house_no' => '17']],
    'zarez pred brojem' => ['Bar, Zelen, 12', '12', ['settlement' => 'Bar', 'street' => 'Zelen', 'house_no' => '12']],
    'bez broja, dva zareza' => ['Hotel, Trg, Kolašin', null, ['settlement' => 'Kolašin', 'street' => 'Hotel, Trg', 'house_no' => null]],
]);

it('never leaves settlement or street empty', function (string $label, ?string $number, array $expected) {
    expect(AddressLabel::parse($label, $number))->toBe($expected);
})->with([
    'prazna ulica' => [', Kolašin', null, ['settlement' => 'Kolašin', 'street' => 'Kolašin', 'house_no' => null]],
    'prazno naselje' => ['Kolašin,', null, ['settlement' => 'Kolašin', 'street' => 'Kolašin', 'house_no' => null]],
    'oznaka je samo broj' => ['45', '45', ['settlement' => '45', 'street' => '45', 'house_no' => '45']],
]);

it('rejects a blank label', function (string $label, ?string $number) {
    expect(fn () => AddressLabel::parse($label, $number))
        ->toThrow(InvalidArgumentException::class, 'The eMapa address label is blank.');
})->with([
    'prazna oznaka' => ['', null],
    'oznaka od razmaka' => ['   ', '5'],
]);
