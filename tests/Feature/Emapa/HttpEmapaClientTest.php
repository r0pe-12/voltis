<?php

use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use App\Contracts\EmapaClient;
use App\Services\Sources\Emapa\HttpEmapaClient;
use GuzzleHttp\Exception\ResponseTimeoutException;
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

beforeEach(function (): void {
    $this->objekti = File::get(base_path('tests/Fixtures/sources/emapa_objekti_at.json'));
    Log::spy();
    Sleep::fake(syncWithCarbon: true);
    $this->freezeTime();
    $this->client = app(EmapaClient::class);
});

it('fetches the building under a point', function (): void {
    Http::fake(['emapa.me/*' => Http::response($this->objekti, 200, ['Content-Type' => 'application/json'])]);

    $building = $this->client->buildingAt(42.43223, 19.27727);

    expect($building)->toBeInstanceOf(EmapaBuilding::class)
        ->and($building->id)->toBe(173393);

    Http::assertSentCount(1);
    Http::assertSent(fn (Request $request): bool => $request->url() === 'https://emapa.me/api/parcele/at?layer=objekti&lng=19.277270&lat=42.432230'
        && $request->method() === 'GET'
        && $request->header('Accept') === ['application/json, text/plain, */*']
        && $request->header('User-Agent') === [HttpEmapaClient::USER_AGENT]
        // Browser fingerprint so Cloudflare does not refuse a bare UA.
        && $request->header('Sec-Ch-Ua') === [HttpEmapaClient::SEC_CH_UA]
        && $request->header('Sec-Ch-Ua-Mobile') === ['?0']
        && $request->header('Sec-Ch-Ua-Platform') === [HttpEmapaClient::SEC_CH_UA_PLATFORM]
        && $request->header('Sec-Fetch-Site') === ['same-origin']
        && $request->header('Referer') === ['https://emapa.me/']
        && $request->header('Origin') === ['https://emapa.me']
        // No cookies configured in the test env: no Cookie goes out.
        && ! $request->hasHeader('Cookie'));
});

it('sends the browser cookies from the cache (and env) when configured', function (): void {
    config([
        'voltis.emapa_cf_clearance' => 'env-cf-token',
        'voltis.emapa_ek_human' => 'env-ek-token',
        'voltis.emapa_extra_cookies' => 'ga=env-ga',
    ]);
    Http::fake(['emapa.me/*' => Http::response($this->objekti, 200, ['Content-Type' => 'application/json'])]);

    $this->client->buildingAt(42.43223, 19.27727);

    Http::assertSent(fn (Request $request): bool => $request->header('Cookie') === ['cf_clearance=env-cf-token; ek_human=env-ek-token; ga=env-ga']);

    // The cache overrides env per field and is re-read on every call. The
    // extra from env still comes along because the cache entry omits it.
    Cache::put(HttpEmapaClient::COOKIES_KEY, ['cf_clearance' => 'fresh-cf', 'ek_human' => 'fresh-ek']);
    Cache::forget(HttpEmapaClient::cacheKey('objekti', 42.43223, 19.27727));

    $this->client->buildingAt(42.43223, 19.27727);

    Http::assertSent(fn (Request $request): bool => $request->header('Cookie') === ['cf_clearance=fresh-cf; ek_human=fresh-ek; ga=env-ga']);
});

it('asks the parcele layer for a parcel', function (): void {
    Http::fake(['emapa.me/*' => Http::response(File::get(base_path('tests/Fixtures/sources/emapa_parcele_at.json')), 200, ['Content-Type' => 'application/json'])]);

    $parcel = $this->client->parcelAt(42.43223, 19.27727);

    expect($parcel)->toBeInstanceOf(EmapaParcel::class)
        ->and($parcel->id)->toBe(570345)
        ->and($parcel->parcelNo)->toBe('2090/144');

    Http::assertSent(fn (Request $request): bool => str_contains($request->url(), 'layer=parcele')
        && $request->url() === 'https://emapa.me/api/parcele/at?layer=parcele&lng=19.277270&lat=42.432230');
});

it('returns null and logs emapa_unavailable when eMapa does not answer 200', function (Closure $response, ?int $status, string $reason): void {
    Http::fake(['emapa.me/*' => $response()]);

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeNull();

    Log::shouldHaveReceived('warning')->with('emapa_unavailable', Mockery::subset([
        'layer' => 'objekti',
        'lat' => 42.43223,
        'lng' => 19.27727,
        'status' => $status,
        'reason' => $reason,
    ]));
})->with([
    '403 Cloudflare' => [fn () => Http::response('<!DOCTYPE html><title>Just a moment...</title>', 403), 403, 'http_status'],
    '404' => [fn () => Http::response('', 404), 404, 'http_status'],
    '500' => [fn () => Http::response('', 500), 500, 'http_status'],
    'pukla veza' => [fn () => Http::failedConnection(), null, 'connection'],
    // The headers arrive, then the body read fails: Guzzle reports it with the response.
    '403, then the body times out' => [fn () => fn (Request $request) => Create::rejectionFor(
        new ResponseTimeoutException('cURL error 28: Operation timed out', $request->toPsrRequest(), new PsrResponse(403)),
    ), 403, 'http_status'],
    '503, then the connection resets' => [fn () => fn (Request $request) => Create::rejectionFor(
        new ResponseTransferException('cURL error 56: Connection reset by peer', $request->toPsrRequest(), new PsrResponse(503)),
    ), 503, 'http_status'],
    '200, then the body times out' => [fn () => fn (Request $request) => Create::rejectionFor(
        new ResponseTimeoutException('cURL error 28: Operation timed out', $request->toPsrRequest(), new PsrResponse(200)),
    ), null, 'connection'],
]);

it('treats a 200 that is not GeoJSON as unavailable', function (): void {
    Http::fake(['emapa.me/*' => Http::response('<html>Just a moment...</html>', 200, ['Content-Type' => 'text/html'])]);

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeNull();

    Log::shouldHaveReceived('warning')->with('emapa_unavailable', Mockery::subset([
        'layer' => 'objekti',
        'status' => 200,
        'reason' => 'invalid_body',
    ]));
});

it('treats JSON that is not a FeatureCollection with features as unavailable', function (string $body): void {
    Http::fake(['emapa.me/*' => Http::response($body, 200, ['Content-Type' => 'application/json'])]);

    expect($this->client->parcelAt(42.43223, 19.27727))->toBeNull()
        ->and(Cache::has(HttpEmapaClient::cacheKey('parcele', 42.43223, 19.27727)))->toBeFalse();

    Log::shouldHaveReceived('warning')->with('emapa_unavailable', Mockery::subset([
        'layer' => 'parcele',
        'status' => 200,
        'reason' => 'invalid_body',
    ]));
})->with([
    'a list' => ['[]'],
    'a string' => ['"FeatureCollection"'],
    'a single Feature' => ['{"type":"Feature","id":570345}'],
    'no features' => ['{"type":"FeatureCollection"}'],
    'features not a list' => ['{"type":"FeatureCollection","features":"none"}'],
]);

it('does not cache a server error, so the next click asks again', function (): void {
    Http::fakeSequence('emapa.me/*')->push('', 500)->push($this->objekti, 200);

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeNull()
        ->and($this->client->buildingAt(42.43223, 19.27727))->toBeInstanceOf(EmapaBuilding::class);

    Http::assertSentCount(2);
});

it('pauses eMapa for 10 minutes after a refusal or a timeout, then asks again', function (Closure $failure): void {
    Http::fakeSequence('emapa.me/*')->pushResponse($failure())->push($this->objekti, 200);

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeNull()
        ->and($this->client->parcelAt(42.0, 19.0))->toBeNull();

    Http::assertSentCount(1);

    $this->travel(HttpEmapaClient::PAUSE_MINUTES)->minutes();
    $this->travel(1)->second();

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeInstanceOf(EmapaBuilding::class);

    Http::assertSentCount(2);
})->with([
    '403 Cloudflare' => [fn () => Http::response('<!DOCTYPE html><title>Just a moment...</title>', 403)],
    '429' => [fn () => Http::response('', 429)],
    'timeout' => [fn () => Http::failedConnection()],
]);

it('caches an answer for 7 days per point rounded to 6 decimals', function (): void {
    Http::fake(['emapa.me/*' => Http::response($this->objekti, 200, ['Content-Type' => 'application/json'])]);

    expect($this->client->buildingAt(42.4322301, 19.2772699))->toBeInstanceOf(EmapaBuilding::class)
        ->and($this->client->buildingAt(42.43223, 19.27727))->toBeInstanceOf(EmapaBuilding::class);

    Http::assertSentCount(1);

    expect(HttpEmapaClient::cacheKey('objekti', 42.43223, 19.27727))->toBe('emapa:objekti:19.277270:42.432230')
        ->and(Cache::has(HttpEmapaClient::cacheKey('objekti', 42.43223, 19.27727)))->toBeTrue();

    // Still cached a minute before the 7 days run out.
    $this->travel(7)->days();
    $this->travel(-1)->minutes();
    $this->client->buildingAt(42.43223, 19.27727);

    Http::assertSentCount(1);

    $this->travel(2)->minutes();

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeInstanceOf(EmapaBuilding::class);

    Http::assertSentCount(2);
});

it('answers from the cache without waiting for the rate lock', function (): void {
    Http::fake(['emapa.me/*' => Http::response($this->objekti, 200, ['Content-Type' => 'application/json'])]);

    $this->client->buildingAt(42.43223, 19.27727);
    $start = now();

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeInstanceOf(EmapaBuilding::class)
        ->and($start->diffInMilliseconds(now()))->toEqual(0);

    Http::assertSentCount(1);
});

it('caches an empty answer and returns null without a warning', function (): void {
    Http::fake(['emapa.me/*' => Http::response('{"type":"FeatureCollection","features":[]}', 200, ['Content-Type' => 'application/json'])]);

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeNull()
        ->and($this->client->buildingAt(42.43223, 19.27727))->toBeNull();

    Http::assertSentCount(1);
    Log::shouldNotHaveReceived('warning');
});

it('sends at most one request per second to eMapa', function (): void {
    Http::fake(['emapa.me/*' => Http::response($this->objekti, 200, ['Content-Type' => 'application/json'])]);

    $start = now();

    $this->client->buildingAt(42.43223, 19.27727);
    $this->client->buildingAt(42.44, 19.26);

    Http::assertSentCount(2);

    expect($start->diffInMilliseconds(now()))->toBeGreaterThanOrEqual(1000);
});

it('gives up with null when the rate lock stays busy', function (): void {
    Http::fake();
    Cache::lock(HttpEmapaClient::RATE_LOCK, 60)->get();
    $start = now();

    expect($this->client->buildingAt(42.43223, 19.27727))->toBeNull()
        // Waits for the lock at most LOCK_WAIT_SECONDS.
        ->and($start->diffInMilliseconds(now()))->toBeLessThanOrEqual(HttpEmapaClient::LOCK_WAIT_SECONDS * 1000);

    Http::assertNothingSent();
    Log::shouldHaveReceived('warning')->with('emapa_unavailable', Mockery::subset([
        'layer' => 'objekti',
        'status' => null,
        'reason' => 'rate_lock_timeout',
    ]));
});

it('joins the base URL without a double slash', function (): void {
    config(['voltis.emapa_base_url' => 'https://emapa.me/']);
    Http::fake(['emapa.me/*' => Http::response($this->objekti, 200, ['Content-Type' => 'application/json'])]);

    $this->client->buildingAt(42.43223, 19.27727);

    Http::assertSent(fn (Request $request): bool => $request->url() === 'https://emapa.me/api/parcele/at?layer=objekti&lng=19.277270&lat=42.432230');
});

it('lets a stray request fail the test instead of hiding it as unavailable', function (): void {
    Http::fake(['example.com/*' => Http::response('', 200)]);

    expect(fn () => $this->client->buildingAt(42.43223, 19.27727))->toThrow(StrayRequestException::class);
});
