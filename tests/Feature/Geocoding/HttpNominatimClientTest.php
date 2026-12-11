<?php

use App\Contracts\Data\GeocodeCandidate;
use App\Contracts\NominatimClient;
use App\Exceptions\SourceUnavailable;
use App\Services\Sources\Nominatim\HttpNominatimClient;
use GuzzleHttp\Exception\ResponseTransferException;
use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response as PsrResponse;
use Illuminate\Http\Client\Request;
use Illuminate\Http\Client\StrayRequestException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Sleep;
use Tests\Feature\Geocoding\GeocodingFixtures;

beforeEach(function (): void {
    Log::spy();
    Sleep::fake(syncWithCarbon: true);
    $this->freezeTime();
    $this->client = app(NominatimClient::class);
});

it('searches Nominatim with the policy parameters', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $this->client->search('  Aerodromska 22   Podgorica ');

    Http::assertSentCount(1);
    Http::assertSent(fn (Request $request): bool => str_starts_with($request->url(), 'https://nominatim.openstreetmap.org/search?')
        && $request->method() === 'GET'
        && $request['q'] === 'Aerodromska 22 Podgorica'
        && $request['format'] === 'jsonv2'
        && $request['countrycodes'] === 'me'
        && $request['limit'] == 5
        && $request['accept-language'] === 'sr-Latn'
        && $request->header('User-Agent') === [config('voltis.nominatim_user_agent')]
        && $request->header('Accept') === ['application/json']);
});

it('sends the User-Agent from the config', function (): void {
    config(['voltis.nominatim_user_agent' => 'Voltis-test/9.9 (tim@voltis.test)']);
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $this->client->search('Aerodromska 22 Podgorica');

    Http::assertSent(fn (Request $request): bool => $request->header('User-Agent') === ['Voltis-test/9.9 (tim@voltis.test)']);
});

it('maps jsonv2 items to candidates', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $candidates = $this->client->search('Aerodromska 22 Podgorica');

    expect($candidates)->toHaveCount(2)
        ->each->toBeInstanceOf(GeocodeCandidate::class)
        ->and($candidates[0]->label)->toBe('22, Aerodromska, Zabjelo, Podgorica, Glavni grad Podgorica, 81000, Crna Gora')
        ->and($candidates[0]->lat)->toBe(42.431993)
        ->and($candidates[0]->lng)->toBe(19.277539)
        ->and($candidates[0]->source)->toBe('nominatim')
        ->and($candidates[1]->label)->toBe('Trg nezavisnosti, Podgorica, Crna Gora')
        ->and($candidates[1]->lat)->toBe(42.441)
        ->and($candidates[1]->lng)->toBe(19.263)
        ->and($candidates[1]->source)->toBe('nominatim');
});

it('skips items that are not usable places and keeps at most 5', function (): void {
    $place = fn (int $number): array => [
        'lat' => '42.43'.$number,
        'lon' => '19.27'.$number,
        'display_name' => "  Mjesto {$number}, Podgorica, Crna Gora ",
    ];

    Http::fake(['nominatim.openstreetmap.org/*' => Http::response([
        'nije objekat',
        ['lat' => 'nije broj', 'lon' => '19.27', 'display_name' => 'Pogrešan lat'],
        ['lat' => '42.43', 'lon' => null, 'display_name' => 'Bez lon'],
        ['lat' => '42.43', 'lon' => '19.27', 'display_name' => '   '],
        ['lat' => '42.43', 'lon' => '19.27', 'display_name' => 123],
        ['lat' => '42.43', 'lon' => '19.27'],
        $place(1), $place(2), $place(3), $place(4), $place(5), $place(6),
    ])]);

    $candidates = $this->client->search('Mjesto Podgorica');

    expect(array_map(fn (GeocodeCandidate $candidate): string => $candidate->label, $candidates))->toBe([
        'Mjesto 1, Podgorica, Crna Gora',
        'Mjesto 2, Podgorica, Crna Gora',
        'Mjesto 3, Podgorica, Crna Gora',
        'Mjesto 4, Podgorica, Crna Gora',
        'Mjesto 5, Podgorica, Crna Gora',
    ])
        ->and($candidates[0]->lat)->toBe(42.431)
        ->and($candidates[0]->lng)->toBe(19.271);
});

it('maps the recorded Nominatim answer inside Montenegro', function (): void {
    $recorded = File::json(base_path('tests/Fixtures/sources/nominatim_search.json'));
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response($recorded)]);

    $candidates = $this->client->search('Aerodromska Podgorica');

    $usable = array_filter($recorded, fn (array $item): bool => isset($item['lat'], $item['lon'], $item['display_name']));

    expect($candidates)->toHaveCount(min(count($usable), HttpNominatimClient::RESULT_LIMIT))
        ->and($candidates[0]->label)->toBe($recorded[0]['display_name']);

    foreach ($candidates as $candidate) {
        // Swapped lat and lon would leave the box.
        expect($candidate->lat)->toBeBetween(41.8, 43.6)
            ->and($candidate->lng)->toBeBetween(18.4, 20.4);
    }
});

it('caches an answer for 7 days per normalized query', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $first = $this->client->search('Aerodromska 22 Podgorica');
    $second = $this->client->search('  aerodromska 22   PODGORICA');

    Http::assertSentCount(1);

    expect($second)->toEqual($first)
        ->and(HttpNominatimClient::cacheKey('  Aerodromska   22 Podgorica '))->toBe('nominatim:search:'.sha1('aerodromska 22 podgorica'))
        ->and(Cache::has(HttpNominatimClient::cacheKey('Aerodromska 22 Podgorica')))->toBeTrue();

    // Still cached a minute before the 7 days run out.
    $this->travel(7)->days();
    $this->travel(-1)->minutes();
    $this->client->search('Aerodromska 22 Podgorica');

    Http::assertSentCount(1);

    $this->travel(2)->minutes();

    expect($this->client->search('Aerodromska 22 Podgorica'))->toEqual($first);

    Http::assertSentCount(2);
});

it('answers from the cache without waiting for the rate lock', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $this->client->search('Aerodromska 22 Podgorica');
    Cache::lock(HttpNominatimClient::RATE_LOCK, 60)->get();
    $start = now();

    expect($this->client->search('Aerodromska 22 Podgorica'))->toHaveCount(2)
        ->and($start->diffInMilliseconds(now()))->toEqual(0);

    Http::assertSentCount(1);
});

it('caches an empty answer', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response([])]);

    expect($this->client->search('Nepostojeća 999 Podgorica'))->toBe([])
        ->and($this->client->search('Nepostojeća 999 Podgorica'))->toBe([]);

    Http::assertSentCount(1);
    Log::shouldNotHaveReceived('warning');
});

it('retries twice, then reports the source as unavailable', function (Closure $fakeThreeFailures, ?int $status, string $reason): void {
    $fakeThreeFailures();

    expect(fn () => $this->client->search('Aerodromska 22 Podgorica'))
        ->toThrow(SourceUnavailable::class, "Source [nominatim] is unavailable: {$reason}");

    Http::assertSentCount(3);
    Log::shouldHaveReceived('warning')->with('nominatim_unavailable', Mockery::on(
        fn (array $context): bool => $context['reason'] === $reason && ! array_key_exists('query', $context),
    ));

    foreach ([1, 2, 3] as $attempt) {
        Log::shouldHaveReceived('warning')->with('nominatim_unavailable', [
            'reason' => $reason,
            'status' => $status,
            'attempt' => $attempt,
        ])->once();
    }

    expect(Cache::has(HttpNominatimClient::cacheKey('Aerodromska 22 Podgorica')))->toBeFalse();
})->with([
    '503' => [fn () => Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->push('', 503)->push('', 503)->push('', 503), 503, 'http_status'],
    '429' => [fn () => Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->push('', 429)->push('', 429)->push('', 429), 429, 'http_status'],
    'pukla veza' => [fn () => Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->pushFailedConnection()->pushFailedConnection()->pushFailedConnection(), null, 'connection'],
    'HTML sa 200' => [fn () => Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->push('<html><title>Greška</title></html>', 200, ['Content-Type' => 'text/html'])
        ->push('<html><title>Greška</title></html>', 200, ['Content-Type' => 'text/html'])
        ->push('<html><title>Greška</title></html>', 200, ['Content-Type' => 'text/html']), 200, 'invalid_body'],
    'JSON objekat sa 200' => [fn () => Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->push(['error' => 'Bad request'])->push(['error' => 'Bad request'])->push(['error' => 'Bad request']), 200, 'invalid_body'],
    // The headers arrive, then the body read fails: Guzzle reports it with the response.
    '503, pa pukne veza' => [fn () => Http::fake(['nominatim.openstreetmap.org/*' => fn (Request $request) => Create::rejectionFor(
        new ResponseTransferException('cURL error 56: Connection reset by peer', $request->toPsrRequest(), new PsrResponse(503)),
    )]), 503, 'http_status'],
]);

it('recovers on the third attempt', function (): void {
    Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->push('', 503)
        ->pushFailedConnection()
        ->push(GeocodingFixtures::nominatimResponse(), 200);
    $start = now();

    expect($this->client->search('Aerodromska 22 Podgorica'))->toHaveCount(2)
        // Every attempt waits for the 1-second rate lock of the one before.
        ->and($start->diffInMilliseconds(now()))->toBeGreaterThanOrEqual(2000)
        ->and(Cache::has(HttpNominatimClient::cacheKey('Aerodromska 22 Podgorica')))->toBeTrue();

    Http::assertSentCount(3);
});

it('does not cache a failure', function (): void {
    Http::fakeSequence('nominatim.openstreetmap.org/*')
        ->push('', 503)
        ->push('', 503)
        ->push('', 503)
        ->push(GeocodingFixtures::nominatimResponse(), 200);

    expect(fn () => $this->client->search('Aerodromska 22 Podgorica'))->toThrow(SourceUnavailable::class)
        ->and(Cache::has(HttpNominatimClient::cacheKey('Aerodromska 22 Podgorica')))->toBeFalse()
        ->and($this->client->search('Aerodromska 22 Podgorica'))->toHaveCount(2);

    Http::assertSentCount(4);
});

it('sends at most one request per second', function (): void {
    Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())]);

    $start = now();

    $this->client->search('Aerodromska 22 Podgorica');
    $this->client->search('Trg nezavisnosti Podgorica');

    Http::assertSentCount(2);

    expect($start->diffInMilliseconds(now()))->toBeGreaterThanOrEqual(1000);
});

it('gives up when the rate lock stays busy', function (): void {
    Http::fake();
    Cache::lock(HttpNominatimClient::RATE_LOCK, 60)->get();
    $start = now();

    expect(fn () => $this->client->search('Aerodromska 22'))
        ->toThrow(SourceUnavailable::class, 'Source [nominatim] is unavailable: rate_lock_timeout')
        // No further attempt waits for the lock again.
        ->and($start->diffInMilliseconds(now()))->toBeLessThanOrEqual(HttpNominatimClient::LOCK_WAIT_SECONDS * 1000);

    Http::assertNothingSent();
    Log::shouldHaveReceived('warning')->with('nominatim_unavailable', Mockery::on(
        fn (array $context): bool => $context['reason'] === 'rate_lock_timeout' && ! array_key_exists('query', $context),
    ));
    Log::shouldHaveReceived('warning')->with('nominatim_unavailable', [
        'reason' => 'rate_lock_timeout',
        'status' => null,
        'attempt' => 1,
    ])->once();
});

it('lets a stray request fail the test instead of hiding it as unavailable', function (): void {
    Http::fake(['example.com/*' => Http::response('', 200)]);

    expect(fn () => $this->client->search('Aerodromska 22 Podgorica'))->toThrow(StrayRequestException::class);
});
