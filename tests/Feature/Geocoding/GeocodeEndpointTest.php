<?php

use App\Support\Sources;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\Feature\Geocoding\GeocodingFixtures;

it('answers from eMapa without calling Nominatim', function (): void {
    GeocodingFixtures::sample();

    $response = $this->getJson(route('api.geocode', ['q' => 'Aerodromska 22 Podgorica']));

    $response->assertOk()
        ->assertJsonPath('candidates.0', [
            'label' => 'Podgorica, Aerodromska 22',
            'lat' => 42.431993,
            'lng' => 19.277539,
            'source' => 'emapa',
        ]);
    expect($response->json('sources'))->toBe(['emapa' => Sources::info('emapa')]);
    Http::assertNothingSent();
});

it('falls back to Nominatim', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $response = $this->getJson(route('api.geocode', ['q' => 'Aerodromska 22 Podgorica']));

    $response->assertOk()
        ->assertJsonCount(2, 'candidates');
    expect(collect($response->json('candidates'))->pluck('source')->all())->toBe(['nominatim', 'nominatim'])
        ->and($response->json('sources'))->toBe(['nominatim' => Sources::info('nominatim')]);
    Http::assertSentCount(1);
});

it('returns an empty list when the address is nowhere', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response([])]);

    $response = $this->getJson(route('api.geocode', ['q' => 'Nepostojeća 1']));

    $response->assertOk()
        ->assertExactJson(['candidates' => [], 'sources' => []]);
    expect($response->getContent())->toContain('"sources":{}');
});

it('says so when Nominatim is down and nothing is local', function (): void {
    Sleep::fake(syncWithCarbon: true);
    $this->freezeTime();
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response('', 503)]);

    $response = $this->getJson(route('api.geocode', ['q' => 'Vuka Karadžića 5 Podgorica']));

    $response->assertServiceUnavailable()
        ->assertExactJson([
            'message' => 'Pretraga adrese trenutno ne radi. Pokušaj ponovo za minut ili pronađi krov pomjeranjem mape.',
        ]);
    Http::assertSentCount(3);
});

it('still answers locally when Nominatim is down', function (): void {
    GeocodingFixtures::sample();
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response('', 503)]);

    $response = $this->getJson(route('api.geocode', ['q' => 'Babljak 74']));

    $response->assertOk()
        ->assertJsonPath('candidates.0.label', 'Babljak 74')
        ->assertJsonPath('candidates.0.source', 'emapa');
    Http::assertNothingSent();
});

it('validates the query', function (array $parameters, string $message): void {
    $response = $this->getJson(route('api.geocode', $parameters));

    $response->assertUnprocessable()
        ->assertJsonValidationErrors(['q' => 'adresa'])
        ->assertJsonPath('errors.q.0', $message);
    Http::assertNothingSent();
})->with([
    'bez parametra' => [[], 'Polje adresa je obavezno.'],
    'samo razmaci' => [['q' => '   '], 'Polje adresa je obavezno.'],
    'dva znaka' => [['q' => 'ab'], 'Polje adresa mora imati najmanje 3 karaktera.'],
    '201 znak' => [['q' => str_repeat('a', 201)], 'Polje adresa ne smije imati više od 200 karaktera.'],
    'niz umjesto teksta' => [['q' => ['Aerodromska 22']], 'Polje adresa mora biti tekst.'],
]);

it('throttles at 30 searches a minute per IP', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response([])]);
    $url = route('api.geocode', ['q' => 'Nepostojeća 1']);

    foreach (range(1, 30) as $search) {
        $this->getJson($url)->assertOk();
    }

    $this->getJson($url)->assertTooManyRequests();
    $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.2'])->getJson($url)->assertOk();
});
