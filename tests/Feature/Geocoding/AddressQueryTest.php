<?php

use App\Services\Geocoding\AddressQuery;
use Illuminate\Support\Facades\DB;

$known = ['Podgorica', 'Berane', 'Herceg Novi', 'Kolašin', 'Babljak', 'Bar'];

it('parses a free-text address', function (string $query, array $expected) use ($known) {
    $parsed = AddressQuery::parse($query, $known);
    expect([$parsed->text, $parsed->houseNo, $parsed->settlement])->toBe($expected);
})->with([
    'ulica broj grad' => ['Aerodromska 22 Podgorica', ['aerodromska', '22', 'Podgorica']],
    'grad poslije zareza' => ['Aerodromska 22, BERANE', ['aerodromska', '22', 'Berane']],
    'kao u chatu' => ['Dositeja Obradovića 2, Podgorica', ['dositeja obradovica', '2', 'Podgorica']],
    'grad prvi, bez razmaka' => ['Podgorica,Dositeja Obradovića 2', ['dositeja obradovica', '2', 'Podgorica']],
    'grad od dvije riječi' => ['Njegoševa 137 Herceg Novi', ['njegoseva', '137', 'Herceg Novi']],
    'broj sa zarezom' => ['Ronkulska ulica 6,8 Bar', ['ronkulska ulica', '6,8', 'Bar']],
    'selo i broj' => ['Babljak 74', ['', '74', 'Babljak']],
    'bez kvačica i broja' => ['Zeljeznicka stanica, KOLASIN', ['zeljeznicka stanica', null, 'Kolašin']],
    'đ u dj' => ['Avda Međedovića', ['avda medjedovica', null, null]],
    'Bar nije u Barska' => ['Barska 5', ['barska', '5', null]],
    'broj u imenu ulice' => ['13. jula 5', ['13. jula', '5', null]],
    'bb' => ['Trg Nezavisnosti bb', ['trg nezavisnosti', 'bb', null]],
    'prazno' => ['   ', ['', null, null]],
]);

it('folds the same way in PHP and in Postgres', function (string $value, string $folded) {
    expect(AddressQuery::fold($value))->toBe($folded)
        ->and(DB::scalar('select '.AddressQuery::foldSql('?::text'), [$value]))->toBe($folded);
})->with([
    ['Željeznička stanica, Kolašin', 'zeljeznicka stanica, kolasin'],
    ['Avda Međedovića', 'avda medjedovica'],
    ['ĐURĐEVIĆA', 'djurdjevica'],
    ['Ćirila i Metodija 6,8', 'cirila i metodija 6,8'],
]);

it('keeps spaces and punctuation when folding', function (string $value, string $folded) {
    expect(AddressQuery::fold($value))->toBe($folded)
        ->and(DB::scalar('select '.AddressQuery::foldSql('?::text'), [$value]))->toBe($folded);
})->with([
    'razmaci oko teksta' => ['  Šipčanik  ', '  sipcanik  '],
    'tačka, zarez i crtica' => ['Br. 5, Žabljak-Đurđevića', 'br. 5, zabljak-djurdjevica'],
]);

it('reads the house number forms eMapa uses', function (string $query, array $expected) use ($known) {
    $parsed = AddressQuery::parse($query, $known);
    expect([$parsed->text, $parsed->houseNo, $parsed->settlement])->toBe($expected);
})->with([
    'broj sa slovom' => ['Aerodromska 22A Podgorica', ['aerodromska', '22a', 'Podgorica']],
    'broj sa kosom crtom' => ['Bulevar Svetog Petra Cetinjskog 12/3', ['bulevar svetog petra cetinjskog', '12/3', null]],
    'broj sa crticom' => ['Vasa Raičkovića 4-6, Berane', ['vasa raickovica', '4-6', 'Berane']],
    'posljednji broj je kućni' => ['13 jula 5', ['13 jula', '5', null]],
    'BB velikim slovima' => ['Trg Nezavisnosti BB', ['trg nezavisnosti', 'bb', null]],
    'tačka iza broja nije broj' => ['Aerodromska 22.', ['aerodromska 22.', null, null]],
]);

it('prefers the settlement with more words, then the longer one', function (string $query, array $knownSettlements, array $expected) {
    $parsed = AddressQuery::parse($query, $knownSettlements);
    expect([$parsed->text, $parsed->houseNo, $parsed->settlement])->toBe($expected);
})->with([
    'dvije riječi prije jedne' => ['Njegoševa 137 Herceg Novi', ['Novi', 'Herceg Novi'], ['njegoseva', '137', 'Herceg Novi']],
    'duže ime prije kraćeg' => ['Bar Podgorica', ['Bar', 'Podgorica'], ['bar', null, 'Podgorica']],
    'riječi naselja moraju stajati zajedno' => ['Novi put, Herceg 3', ['Herceg Novi'], ['novi put herceg', '3', null]],
]);

it('splits the query on any kind of space', function () use ($known) {
    $parsed = AddressQuery::parse("Aerodromska\u{00A0}22\tPodgorica\u{2009}", $known);
    expect([$parsed->text, $parsed->houseNo, $parsed->settlement])->toBe(['aerodromska', '22', 'Podgorica']);
});

it('ignores blank known settlements', function () {
    $parsed = AddressQuery::parse('Aerodromska 22', ['', '   ', ',']);
    expect([$parsed->text, $parsed->houseNo, $parsed->settlement])->toBe(['aerodromska', '22', null]);
});
