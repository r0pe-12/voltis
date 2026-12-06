<?php

use App\Contracts\Data\SimulateRequest;
use App\Contracts\Data\ValidateRequest;
use App\Contracts\Data\ValidateResult;
use App\Contracts\Data\WeatherHour;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Services\Sources\PvEngine\HttpPvEngineClient;
use App\Services\Sources\PvEngine\PvEngineWire;
use App\Support\Parameters;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\Feature\Series\SeriesFixtures;

beforeEach(function () {
    Sleep::fake();
    config(['voltis.pv_engine_url' => 'http://pv-engine.test']);
    $this->seed(ParametersSeeder::class);
});

/**
 * The reference request of the pv-engine schema
 * (pv-engine/tests/fixtures/simulate_request.json).
 *
 * @return array<string, mixed>
 */
function pvEngineSimulateFixture(): array
{
    $path = dirname(__DIR__, 3).'/pv-engine/tests/fixtures/simulate_request.json';

    return json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
}

/**
 * The first $count hours of the recorded Open-Meteo forecast as WeatherHour.
 *
 * @return list<WeatherHour>
 */
function pvEngineForecastHours(int $count): array
{
    $hourly = SeriesFixtures::forecast()['hourly'];

    return array_map(fn (int $i): WeatherHour => new WeatherHour(
        CarbonImmutable::createFromFormat('Y-m-d\TH:i', $hourly['time'][$i], 'UTC'),
        (float) $hourly['shortwave_radiation'][$i],
        (float) $hourly['direct_normal_irradiance'][$i],
        (float) $hourly['diffuse_radiation'][$i],
        (float) $hourly['temperature_2m'][$i],
        (float) $hourly['wind_speed_10m'][$i],
    ), range(0, $count - 1));
}

/**
 * A simulate request for one roof of the reference request, renamed to
 * $roofId, with one weather hour at 2026-12-04T10:00Z.
 */
function pvEngineSimulateRequest(string $roofId = '7'): SimulateRequest
{
    $roof = ['id' => $roofId] + pvEngineSimulateFixture()['roofs'][0];

    return new SimulateRequest(
        [$roof],
        [$roof['cell'] => PvEngineWire::weatherHours([
            new WeatherHour(CarbonImmutable::parse('2026-12-04T10:00:00Z'), 357.0, 635.9, 103.0, 7.3, 0.98),
        ])],
        PvEngineWire::model(app(Parameters::class)),
    );
}

it('sends a simulate body with the pv-engine schema keys', function () {
    Http::fake(['pv-engine.test/simulate' => SeriesFixtures::pvEngineEcho()]);
    $fixture = pvEngineSimulateFixture();
    $roof = $fixture['roofs'][0];
    $cell = $roof['cell'];

    $result = app(HttpPvEngineClient::class)->simulate(new SimulateRequest(
        [$roof],
        [$cell => PvEngineWire::weatherHours(pvEngineForecastHours(2))],
        PvEngineWire::model(app(Parameters::class)),
    ));

    /** @var Request $sent */
    $sent = Http::recorded()->sole()[0];
    $body = $sent->data();
    expect($sent->method())->toBe('POST')
        ->and($sent->url())->toBe('http://pv-engine.test/simulate')
        ->and(array_keys($body))->toEqualCanonicalizing(array_keys($fixture))
        ->and(array_keys($body['model']))->toEqualCanonicalizing(array_keys($fixture['model']))
        ->and(array_keys($body['roofs'][0]))->toEqualCanonicalizing(array_keys($fixture['roofs'][0]))
        ->and(array_keys($body['series'][$cell][0]))->toEqualCanonicalizing(array_keys($fixture['series'][$cell][0]))
        ->and($body['series'][$cell][0]['ts'])->toBe('2026-11-20T00:00:00Z');
    expect($body['model'])->toEqual(['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84])
        ->and($body['roofs'])->toEqual([$roof])
        ->and($body['series'])->toEqual([$cell => [
            ['ts' => '2026-11-20T00:00:00Z', 'ghi' => 0.0, 'dni' => 0.0, 'dhi' => 0.0, 'temp' => 16.1, 'wind' => 1.82],
            ['ts' => '2026-11-20T01:00:00Z', 'ghi' => 0.0, 'dni' => 0.0, 'dhi' => 0.0, 'temp' => 15.6, 'wind' => 0.99],
        ]]);
    expect($result)->toHaveCount(1)
        ->and($result[$roof['id']])->toHaveCount(2)
        ->and($result[$roof['id']][1]['ts']->equalTo(CarbonImmutable::parse('2026-11-20T01:00:00Z')))->toBeTrue()
        ->and($result[$roof['id']][1]['kwh'])->toBe(0.0);
});

it('returns simulated kwh per roof with utc timestamps', function () {
    Http::fake(['pv-engine.test/simulate' => Http::response(
        '{"results":[{"roof_id":"7","hours":[{"ts":"2026-12-04T10:00:00Z","kwh":1.234}]}]}',
    )]);

    $result = app(HttpPvEngineClient::class)->simulate(pvEngineSimulateRequest('7'));

    expect($result)->toHaveCount(1)
        ->and($result)->toHaveKey('7')
        ->and($result['7'])->toHaveCount(1)
        ->and($result['7'][0]['ts'])->toBeInstanceOf(CarbonImmutable::class)
        ->and($result['7'][0]['ts']->equalTo(CarbonImmutable::parse('2026-12-04T10:00Z')))->toBeTrue()
        ->and($result['7'][0]['ts']->timezoneName)->toBe('UTC')
        ->and($result['7'][0]['kwh'])->toBe(1.234);
});

it('reads pv-engine timestamps with an offset as utc and kwh as float', function () {
    Http::fake(['pv-engine.test/simulate' => Http::response(
        '{"results":[{"roof_id":"7","hours":[{"ts":"2026-12-04T11:00:00+01:00","kwh":2}]},{"roof_id":"8","hours":[]}]}',
    )]);

    $result = app(HttpPvEngineClient::class)->simulate(pvEngineSimulateRequest('7'));

    expect($result)->toHaveCount(2)
        ->and($result['7'][0]['ts']->timezoneName)->toBe('UTC')
        ->and(PvEngineWire::timestamp($result['7'][0]['ts']))->toBe('2026-12-04T10:00:00Z')
        ->and($result['7'][0]['kwh'])->toBe(2.0)
        ->and($result['8'])->toBe([]);
});

it('reads the model parameters from the parameters table', function () {
    DB::table('parameters')->where('key', 'usable_factor')->update(['value' => null]);
    $p = app(Parameters::class);

    expect(PvEngineWire::model($p))->toBe(['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84])
        ->and(PvEngineWire::parameter($p, 'gamma_pdc'))->toBe(-0.0029)
        ->and(fn () => PvEngineWire::parameter($p, 'usable_factor'))
        ->toThrow(fn (MissingParameter $e) => expect($e->key)->toBe('usable_factor'))
        ->and(fn () => PvEngineWire::parameter($p, 'no_such_parameter'))
        ->toThrow(fn (MissingParameter $e) => expect($e->key)->toBe('no_such_parameter'));
});

it('formats a timestamp in utc without changing it', function () {
    $local = Carbon::parse('2026-12-04 11:00:00', 'Europe/Podgorica');

    expect(PvEngineWire::timestamp($local))->toBe('2026-12-04T10:00:00Z')
        ->and($local->timezoneName)->toBe('Europe/Podgorica')
        ->and($local->format('Y-m-d H:i:s'))->toBe('2026-12-04 11:00:00')
        ->and(PvEngineWire::timestamp(CarbonImmutable::parse('2005-01-01T10:40:30Z')))->toBe('2005-01-01T10:40:30Z');
});

it('maps weather hours to the pv-engine field names', function () {
    $hours = PvEngineWire::weatherHours([
        new WeatherHour(CarbonImmutable::parse('2026-12-04T11:00:00+01:00'), 357.0, 635.9, 103.0, 7.3, 0.98),
        new WeatherHour(CarbonImmutable::parse('2026-12-04T11:00:00Z'), 389.0, 640.2, 110.0, 8.1, 1.2),
    ]);

    expect($hours)->toBe([
        ['ts' => '2026-12-04T10:00:00Z', 'ghi' => 357.0, 'dni' => 635.9, 'dhi' => 103.0, 'temp' => 7.3, 'wind' => 0.98],
        ['ts' => '2026-12-04T11:00:00Z', 'ghi' => 389.0, 'dni' => 640.2, 'dhi' => 110.0, 'temp' => 8.1, 'wind' => 1.2],
    ]);
});

it('throws SourceUnavailable when pv-engine is down', function (array $fake, int $sent, int $sleeps, string $reason) {
    Http::fake($fake);

    expect(fn () => app(HttpPvEngineClient::class)->simulate(pvEngineSimulateRequest()))
        ->toThrow(function (SourceUnavailable $e) use ($reason) {
            expect($e->getMessage())->toContain('pv-engine')
                ->and($e->source)->toBe('pv-engine')
                ->and($e->reason)->toContain($reason);
        });
    Http::assertSentCount($sent);
    Sleep::assertSleptTimes($sleeps);
})->with([
    'three 503 answers' => [
        fn () => ['pv-engine.test/simulate' => Http::sequence()
            ->push(['detail' => 'Service Unavailable'], 503)
            ->push(['detail' => 'Service Unavailable'], 503)
            ->push(['detail' => 'Service Unavailable'], 503)],
        3,
        2,
        'HTTP 503',
    ],
    'a failed connection' => [
        fn () => ['pv-engine.test/simulate' => Http::failedConnection()],
        3,
        2,
        'connection failed',
    ],
    'a 200 body without results' => [
        fn () => ['pv-engine.test/simulate' => Http::response(['detail' => 'ok'])],
        1,
        0,
        'results',
    ],
]);

it('throws SourceUnavailable for a malformed simulate answer', function (string $body, string $reason) {
    Http::fake(['pv-engine.test/simulate' => Http::response($body)]);

    expect(fn () => app(HttpPvEngineClient::class)->simulate(pvEngineSimulateRequest()))
        ->toThrow(function (SourceUnavailable $e) use ($reason) {
            expect($e->source)->toBe('pv-engine')
                ->and($e->reason)->toContain($reason)
                ->and($e->reason)->toContain('HTTP 200');
        });
    Http::assertSentCount(1);
    Sleep::assertNeverSlept();
})->with([
    'a result without hours' => ['{"results":[{"roof_id":"7"}]}', 'hours'],
    'a result without roof_id' => ['{"results":[{"hours":[]}]}', 'roof_id'],
    'a timestamp without an offset' => ['{"results":[{"roof_id":"7","hours":[{"ts":"2026-12-04T10:00:00","kwh":1.0}]}]}', 'ts'],
    'a rolled-over day' => ['{"results":[{"roof_id":"7","hours":[{"ts":"2026-02-30T10:00:00Z","kwh":1.0}]}]}', 'ts'],
    'hour 24' => ['{"results":[{"roof_id":"7","hours":[{"ts":"2026-12-04T24:00:00Z","kwh":0.4}]}]}', 'ts'],
    'a non-numeric kwh' => ['{"results":[{"roof_id":"7","hours":[{"ts":"2026-12-04T10:00:00Z","kwh":"1.0"}]}]}', 'kwh'],
    'a body that is not json' => ['<html>Bad Gateway</html>', 'results'],
]);

it('does not retry a 422 from pv-engine', function () {
    Http::fake(['pv-engine.test/simulate' => Http::response(['detail' => [['loc' => ['body', 'roofs', 0, 'kwp'], 'msg' => 'Input should be greater than 0']]], 422)]);

    expect(fn () => app(HttpPvEngineClient::class)->simulate(pvEngineSimulateRequest()))
        ->toThrow(function (SourceUnavailable $e) {
            expect($e->getMessage())->toContain('pv-engine')
                ->and($e->reason)->toContain('HTTP 422')
                ->and($e->reason)->toContain('Input should be greater than 0');
        });
    Http::assertSentCount(1);
    Sleep::assertNeverSlept();
});

it('puts at most 200 characters of the answer body in the message', function () {
    Http::fake(['pv-engine.test/simulate' => Http::response(str_repeat('x', 1000), 422)]);

    expect(fn () => app(HttpPvEngineClient::class)->simulate(pvEngineSimulateRequest()))
        ->toThrow(function (SourceUnavailable $e) {
            expect($e->reason)->toContain(str_repeat('x', 200))
                ->and($e->reason)->not->toContain(str_repeat('x', 201));
        });
});

it('sends an empty series as a json object', function () {
    Http::fake(['pv-engine.test/simulate' => Http::response(['results' => []])]);

    $result = app(HttpPvEngineClient::class)->simulate(new SimulateRequest([], [], PvEngineWire::model(app(Parameters::class))));

    expect($result)->toBe([]);
    Http::assertSent(fn (Request $r) => str_contains($r->body(), '"series":{}') && str_contains($r->body(), '"roofs":[]'));
});

it('fails loudly when the echo fake gets a roof whose cell has no series', function () {
    Http::fake(['pv-engine.test/simulate' => SeriesFixtures::pvEngineEcho()]);
    $request = pvEngineSimulateRequest();
    $otherCell = ['42.4625_19.2625' => $request->series['42.4375_19.2875']];

    expect(fn () => app(HttpPvEngineClient::class)->simulate(new SimulateRequest($request->roofs, $otherCell, $request->model)))
        ->toThrow(ErrorException::class, 'Undefined array key "42.4375_19.2875"');
});

it('validates a roof against the pvgis yearly total', function () {
    Http::fake(['pv-engine.test/validate' => Http::response('{"engine_kwh_year": 1395, "pvgis_kwh_year": 1402, "diff_pct": -0.5}')]);
    $roof = pvEngineSimulateFixture()['roofs'][0];

    $result = app(HttpPvEngineClient::class)->validate(new ValidateRequest(
        $roof,
        [
            new WeatherHour(CarbonImmutable::parse('2005-01-01T10:40:30Z'), 210.0, 480.5, 60.0, 4.2, 1.3),
            new WeatherHour(CarbonImmutable::parse('2005-01-01T11:40:30Z'), 250.0, 520.0, 70.0, 5.1, 1.1),
        ],
        1402.0,
        PvEngineWire::model(app(Parameters::class)),
    ));

    expect($result)->toEqual(new ValidateResult(1395.0, 1402.0, -0.5))
        ->and($result->engineKwhYear)->toBe(1395.0)
        ->and($result->pvgisKwhYear)->toBe(1402.0)
        ->and($result->diffPct)->toBe(-0.5);

    /** @var Request $sent */
    $sent = Http::recorded()->sole()[0];
    $body = $sent->data();
    expect($sent->method())->toBe('POST')
        ->and($sent->url())->toBe('http://pv-engine.test/validate')
        ->and(array_keys($body))->toEqualCanonicalizing(['model', 'roof', 'tmy', 'pvgis_kwh_year'])
        ->and($body['pvgis_kwh_year'])->toEqual(1402)
        ->and($body['roof'])->toEqual($roof)
        ->and($body['model'])->toEqual(['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84])
        ->and($body['tmy'])->toHaveCount(2)
        ->and(array_keys($body['tmy'][0]))->toBe(['ts', 'ghi', 'dni', 'dhi', 'temp', 'wind'])
        ->and($body['tmy'][0]['ts'])->toBe('2005-01-01T10:40:30Z')
        ->and($body['tmy'][1])->toEqual(['ts' => '2005-01-01T11:40:30Z', 'ghi' => 250.0, 'dni' => 520.0, 'dhi' => 70.0, 'temp' => 5.1, 'wind' => 1.1]);
});

it('throws SourceUnavailable when validate fails', function (array $fake, int $sent, string $reason) {
    Http::fake($fake);
    $roof = pvEngineSimulateFixture()['roofs'][0];

    expect(fn () => app(HttpPvEngineClient::class)->validate(new ValidateRequest($roof, [], 1402.0, PvEngineWire::model(app(Parameters::class)))))
        ->toThrow(function (SourceUnavailable $e) use ($reason) {
            expect($e->source)->toBe('pv-engine')
                ->and($e->reason)->toContain($reason);
        });
    Http::assertSentCount($sent);
})->with([
    'three 502 answers' => [
        fn () => ['pv-engine.test/validate' => Http::sequence()
            ->push('Bad Gateway', 502)
            ->push('Bad Gateway', 502)
            ->push('Bad Gateway', 502)],
        3,
        'HTTP 502',
    ],
    'a body without diff_pct' => [
        fn () => ['pv-engine.test/validate' => Http::response(['engine_kwh_year' => 1395, 'pvgis_kwh_year' => 1402])],
        1,
        'diff_pct',
    ],
]);
