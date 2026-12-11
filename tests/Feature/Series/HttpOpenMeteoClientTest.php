<?php

use App\Contracts\Data\RadiationHour;
use App\Contracts\Data\WeatherHour;
use App\Exceptions\SourceUnavailable;
use App\Services\Sources\OpenMeteo\HttpOpenMeteoClient;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\Feature\Series\SeriesFixtures;

beforeEach(function () {
    Sleep::fake();
});

it('maps a multi-location forecast to cells by request order', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecastForLocations(2))]);

    $hours = app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875', '42.4625_19.2625']);

    $at = fn (string $cell) => collect($hours[$cell])
        ->first(fn (WeatherHour $h) => $h->ts->equalTo(CarbonImmutable::parse('2026-12-04T10:00:00Z')));
    expect($hours['42.4375_19.2875'])->toHaveCount(384)
        ->and([$at('42.4375_19.2875')->ghi, $at('42.4375_19.2875')->dni, $at('42.4375_19.2875')->dhi])->toBe([357.0, 635.9, 103.0])
        ->and($at('42.4375_19.2875')->tempC)->toBe(7.3)
        ->and($at('42.4375_19.2875')->windMs)->toBe(0.98)
        ->and($at('42.4375_19.2875')->ts->timezoneName)->toBe('UTC')
        ->and($at('42.4625_19.2625')->tempC)->toEqualWithDelta(17.3, 1e-9);
    Http::assertSentCount(1);
    Http::assertSent(fn (Request $r) => $r['latitude'] === '42.4375,42.4625'
        && $r['longitude'] === '19.2875,19.2625'
        && $r['past_days'] == 1 && $r['forecast_days'] == 2
        && $r['timezone'] === 'GMT' && $r['wind_speed_unit'] === 'ms'
        && $r['hourly'] === 'shortwave_radiation,direct_normal_irradiance,diffuse_radiation,temperature_2m,wind_speed_10m');
});

it('accepts a single-location forecast object', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecast())]);

    $hours = app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875']);

    expect($hours)->toHaveKeys(['42.4375_19.2875'])
        ->and($hours['42.4375_19.2875'])->toHaveCount(384);
    Http::assertSent(fn (Request $r) => $r['latitude'] === '42.4375' && $r['longitude'] === '19.2875');
});

it('does not call open-meteo for an empty cell list', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecast())]);

    expect(app(HttpOpenMeteoClient::class)->forecast([]))->toBe([]);
    Http::assertNothingSent();
});

it('skips forecast hours with a missing value', function () {
    $forecast = SeriesFixtures::forecast();
    $forecast['hourly']['temperature_2m'][0] = null;
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response($forecast)]);

    $hours = app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875'])['42.4375_19.2875'];

    expect($hours)->toHaveCount(383)
        ->and(collect($hours)->contains(fn (WeatherHour $h) => $h->ts->equalTo(CarbonImmutable::parse('2026-11-20T00:00:00Z'))))->toBeFalse()
        ->and($hours[0]->ts->toIso8601ZuluString())->toBe('2026-11-20T01:00:00Z');
});

it('throws SourceUnavailable for a malformed forecast', function (int $status, array $body, array $cells, string $reason) {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response($body, $status)]);

    expect(fn () => app(HttpOpenMeteoClient::class)->forecast($cells))
        ->toThrow(function (SourceUnavailable $e) use ($reason) {
            expect($e->getMessage())->toContain('open-meteo-forecast')
                ->and($e->reason)->toContain($reason);
        });
})->with([
    'a 400 error' => [
        400,
        ['error' => true, 'reason' => 'Latitude must be in range of -90 to 90°'],
        ['42.4375_19.2875'],
        'HTTP 400',
    ],
    'a body without hourly' => [
        200,
        fn () => Arr::except(SeriesFixtures::forecast(), 'hourly'),
        ['42.4375_19.2875'],
        'hourly.time',
    ],
    'columns of different length' => [
        200,
        function () {
            $forecast = SeriesFixtures::forecast();
            array_pop($forecast['hourly']['shortwave_radiation']);

            return $forecast;
        },
        ['42.4375_19.2875'],
        'hourly.shortwave_radiation',
    ],
    'a non-UTC offset' => [
        200,
        fn () => array_replace(SeriesFixtures::forecast(), ['utc_offset_seconds' => 3600]),
        ['42.4375_19.2875'],
        'utc_offset_seconds',
    ],
    'one location for two cells' => [
        200,
        fn () => [SeriesFixtures::forecast()],
        ['42.4375_19.2875', '42.4625_19.2625'],
        'expected 2 locations',
    ],
]);

it('retries a failing forecast twice before giving up', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::sequence()
        ->push(['error' => true], 503)
        ->push(['error' => true], 503)
        ->push(['error' => true], 503)]);

    expect(fn () => app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875']))
        ->toThrow(SourceUnavailable::class, 'open-meteo-forecast');
    Http::assertSentCount(3);
    Sleep::assertSleptTimes(2);
    Sleep::assertSequence([Sleep::for(500)->milliseconds(), Sleep::for(500)->milliseconds()]);
});

it('retries a forecast that cannot connect before giving up', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::failedConnection()]);

    expect(fn () => app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875']))
        ->toThrow(SourceUnavailable::class, 'open-meteo-forecast');
    Sleep::assertSleptTimes(2);
});

it('does not retry a 400 forecast response', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response(['error' => true, 'reason' => 'Parameter hourly is invalid'], 400)]);

    expect(fn () => app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875']))
        ->toThrow(SourceUnavailable::class, 'open-meteo-forecast');
    Http::assertSentCount(1);
    Sleep::assertNeverSlept();
});

it('returns satellite hours inside the window and skips unprocessed hours', function () {
    Http::fake(['satellite-api.open-meteo.com/v1/archive*' => Http::response(SeriesFixtures::satellite())]);

    $hours = app(HttpOpenMeteoClient::class)->satellite(
        '42.4375_19.2875',
        CarbonImmutable::parse('2026-12-03T23:00:00Z'),
        CarbonImmutable::parse('2026-12-04T23:00:00Z'),
    );

    expect($hours)->toHaveCount(10)
        ->and($hours)->each->toBeInstanceOf(RadiationHour::class);
    expect($hours[0]->ts->toIso8601ZuluString())->toBe('2026-12-04T00:00:00Z')
        ->and($hours[0]->ts->timezoneName)->toBe('UTC')
        ->and($hours[9]->ts->toIso8601ZuluString())->toBe('2026-12-04T09:00:00Z');
    Http::assertSentCount(1);
    Http::assertSent(fn (Request $r) => $r['latitude'] === '42.4375'
        && $r['longitude'] === '19.2875'
        && $r['models'] === 'satellite_radiation_seamless'
        && $r['start_date'] === '2026-12-03'
        && $r['end_date'] === '2026-12-04'
        && $r['timezone'] === 'GMT'
        && $r['hourly'] === 'shortwave_radiation,direct_normal_irradiance,diffuse_radiation');
});

it('reads satellite values for the exact hour', function () {
    Http::fake(['satellite-api.open-meteo.com/v1/archive*' => Http::response(SeriesFixtures::satellite())]);

    $hours = app(HttpOpenMeteoClient::class)->satellite(
        '42.4375_19.2875',
        CarbonImmutable::parse('2026-12-03T10:00:00Z'),
        CarbonImmutable::parse('2026-12-04T10:00:00Z'),
    );

    $hour = collect($hours)->first(fn (RadiationHour $h) => $h->ts->equalTo(CarbonImmutable::parse('2026-12-03T11:00:00Z')));
    expect($hours)->toHaveCount(23)
        ->and([$hour->ghi, $hour->dni, $hour->dhi])->toBe([431.2, 799.1, 89.5]);
});

it('includes the satellite hour at the upper bound of the window', function () {
    Http::fake(['satellite-api.open-meteo.com/v1/archive*' => Http::response(SeriesFixtures::satellite())]);

    $hours = app(HttpOpenMeteoClient::class)->satellite(
        '42.4375_19.2875',
        CarbonImmutable::parse('2026-12-04T00:00:00Z'),
        CarbonImmutable::parse('2026-12-04T09:00:00Z'),
    );

    $last = $hours[array_key_last($hours)];
    expect($hours)->toHaveCount(9)
        ->and($hours[0]->ts->toIso8601ZuluString())->toBe('2026-12-04T01:00:00Z')
        ->and($last->ts->toIso8601ZuluString())->toBe('2026-12-04T09:00:00Z')
        ->and([$last->ghi, $last->dni, $last->dhi])->toBe([317.7, 733.0, 76.0]);
    Http::assertSent(fn (Request $r) => $r['start_date'] === '2026-12-04' && $r['end_date'] === '2026-12-04');
});

it('throws SourceUnavailable when the satellite api fails', function () {
    Http::fake(['satellite-api.open-meteo.com/v1/archive*' => Http::sequence()
        ->push(['error' => true], 500)
        ->push(['error' => true], 500)
        ->push(['error' => true], 500)]);

    expect(fn () => app(HttpOpenMeteoClient::class)->satellite(
        '42.4375_19.2875',
        CarbonImmutable::parse('2026-12-03T10:00:00Z'),
        CarbonImmutable::parse('2026-12-04T10:00:00Z'),
    ))->toThrow(SourceUnavailable::class, 'open-meteo-satellite');
    Http::assertSentCount(3);
});

it('asks the forecast of a window by utc days and keeps the hours inside it', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecast())]);

    $hours = app(HttpOpenMeteoClient::class)->forecastBetween(
        ['42.4375_19.2875'],
        CarbonImmutable::parse('2026-11-21T10:00:00Z'),
        CarbonImmutable::parse('2026-12-03T00:00:00Z'),
    );

    $window = $hours['42.4375_19.2875'];
    expect($window)->toHaveCount(14 + 11 * 24)
        ->and($window[0]->ts->toIso8601ZuluString())->toBe('2026-11-21T11:00:00Z')
        ->and(end($window)->ts->toIso8601ZuluString())->toBe('2026-12-03T00:00:00Z');
    Http::assertSentCount(1);
    Http::assertSent(fn (Request $r) => $r['start_date'] === '2026-11-21'
        && $r['end_date'] === '2026-12-03'
        && ! isset($r['past_days']) && ! isset($r['forecast_days'])
        && $r['timezone'] === 'GMT' && $r['wind_speed_unit'] === 'ms');
});
