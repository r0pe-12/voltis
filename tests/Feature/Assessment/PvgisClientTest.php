<?php

use App\Contracts\Data\PvcalcRequest;
use App\Contracts\PvgisClient;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();

    $realData = json_decode((string) file_get_contents(base_path('docs/design/data/real-data.json')), true, flags: JSON_THROW_ON_ERROR);
    $this->terrain = $realData['horizon']['terrain_36_from_north_cw'];
    $this->request = new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, $this->terrain);
    $this->client = app(PvgisClient::class);
});

it('reads yearly and monthly production from PVcalc', function (): void {
    PvgisFake::up();

    $result = $this->client->pvcalc($this->request);

    expect($result->kwhYear)->toBe(1280.4)
        ->and($result->kwhMonth)->toHaveCount(12)
        ->and($result->kwhMonth[0])->toBe(63.12)
        ->and($result->kwhMonth[11])->toBe(56.2)
        ->and($result->kwhMonth)->toBe([63.12, 70.11, 104.82, 120.0, 136.69, 145.98, 158.93, 148.22, 117.87, 95.85, 62.61, 56.2])
        ->and($result->specificYield)->toBe(1280.4)
        ->and($result->sourceVersion)->toBe('PVGIS 5.3 PVGIS-SARAH3 2005–2023')
        ->and($result->fetchedAt->toIso8601String())->toBe('2026-12-04T10:45:00+00:00');

    [$sent] = Http::recorded()->sole();
    $query = PvgisFake::query($sent);

    expect($sent->method())->toBe('GET')
        ->and(strtok($sent->url(), '?'))->toBe('https://re.jrc.ec.europa.eu/api/v5_3/PVcalc')
        ->and($query)->toMatchArray([
            'lat' => '42.432260',
            'lon' => '19.277240',
            'peakpower' => '1',
            'loss' => '14',
            'angle' => '30',
            'aspect' => '54',
            'usehorizon' => '1',
            'outputformat' => 'json',
        ])
        ->and(array_keys($query))->toEqualCanonicalizing(['lat', 'lon', 'peakpower', 'loss', 'angle', 'aspect', 'usehorizon', 'userhorizon', 'outputformat'])
        ->and($query['userhorizon'])->toBe(implode(',', array_map(fn ($v) => number_format($v, 1, '.', ''), $this->terrain)))
        ->and($query['userhorizon'])->toStartWith('3.8,4.1,2.8');
});

it('derives specific yield from the peak power', function (): void {
    PvgisFake::up();

    $result = $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 2.0, 14.0, $this->terrain));

    expect($result->specificYield)->toBe(640.2)
        ->and(PvgisFake::query(Http::recorded()->sole()[0])['peakpower'])->toBe('2');
});

it('lets PVGIS use its own terrain without a horizon', function (): void {
    PvgisFake::up();

    $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, null));

    expect(PvgisFake::query(Http::recorded()->sole()[0]))
        ->not->toHaveKey('userhorizon')
        ->not->toHaveKey('usehorizon');
});

it('turns the PVGIS horizon profile into 36 values from north', function (): void {
    PvgisFake::up();

    $horizon = $this->client->horizon(42.43226, 19.27724);

    expect($horizon)->toBe($this->terrain)
        ->and($horizon[0])->toBe(3.8)
        ->and($horizon[8])->toBe(5.3);

    [$sent] = Http::recorded()->sole();

    expect(strtok($sent->url(), '?'))->toBe('https://re.jrc.ec.europa.eu/api/v5_3/printhorizon')
        ->and(PvgisFake::query($sent))->toBe(['lat' => '42.432260', 'lon' => '19.277240', 'outputformat' => 'json']);
});

it('reads the optimal angles', function (): void {
    PvgisFake::up();
    $fixture = PvgisFake::json('tests/Feature/Assessment/Fixtures/pvgis_optimal.json');

    $angles = $this->client->optimalAngles(42.43226, 19.27724);

    expect($angles->tiltDeg)->toBe((float) $fixture['inputs']['mounting_system']['fixed']['slope']['value'])
        ->and($angles->aspectDeg)->toBe((float) $fixture['inputs']['mounting_system']['fixed']['azimuth']['value'])
        ->and($angles->specificYield)->toBe(round($fixture['outputs']['totals']['fixed']['E_y'], 1))
        ->and([$angles->tiltDeg, $angles->aspectDeg, $angles->specificYield])->toBe([37.0, -2.0, 1411.2]);

    [$sent] = Http::recorded()->sole();

    expect(strtok($sent->url(), '?'))->toBe('https://re.jrc.ec.europa.eu/api/v5_3/PVcalc')
        ->and(PvgisFake::query($sent))->toBe([
            'lat' => '42.432260',
            'lon' => '19.277240',
            'peakpower' => '1',
            'loss' => '14',
            'optimalangles' => '1',
            'outputformat' => 'json',
        ]);
});

it('caches answers per roof and horizon', function (): void {
    PvgisFake::up();
    $changedHorizon = $this->terrain;
    $changedHorizon[18] += 1.0;

    $this->client->pvcalc($this->request);
    $this->client->pvcalc($this->request);

    expect(PvgisFake::calls('PVcalc'))->toBe(1);

    $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 55.0, 1.0, 14.0, $this->terrain));

    expect(PvgisFake::calls('PVcalc'))->toBe(2);

    $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, $changedHorizon));

    expect(PvgisFake::calls('PVcalc'))->toBe(3);

    $this->client->horizon(42.43226, 19.27724);
    $this->client->horizon(42.43226, 19.27724);

    expect(PvgisFake::calls('printhorizon'))->toBe(1);

    $this->travelTo('2027-01-04 10:46:00');
    $this->client->pvcalc($this->request);

    expect(PvgisFake::calls('PVcalc'))->toBe(4);
});

it('asks PVGIS for the angles of the cache key, to one decimal', function (): void {
    PvgisFake::up();

    $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.04, 53.96, 1.0, 14.0, $this->terrain));
    $this->client->pvcalc($this->request);

    expect(PvgisFake::calls('PVcalc'))->toBe(1)
        ->and(PvgisFake::query(Http::recorded()->sole()[0]))->toMatchArray(['angle' => '30', 'aspect' => '54']);
});

it('keeps peak power, loss and the use of a horizon apart in the cache', function (): void {
    PvgisFake::up();

    $this->client->pvcalc($this->request);
    $doubled = $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 2.0, 14.0, $this->terrain));
    $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 15.0, $this->terrain));
    $this->client->pvcalc(new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, null));

    expect(PvgisFake::calls('PVcalc'))->toBe(4)
        ->and($doubled->specificYield)->toBe(640.2);
});

it('keeps the moment of the fetch for a cached answer', function (): void {
    PvgisFake::up();
    $this->client->pvcalc($this->request);
    $this->travelTo('2026-12-05 08:00:00');

    $cached = $this->client->pvcalc($this->request);

    expect(PvgisFake::calls('PVcalc'))->toBe(1)
        ->and($cached->fetchedAt->toIso8601String())->toBe('2026-12-04T10:45:00+00:00')
        ->and($cached->kwhMonth)->toHaveCount(12)
        ->and($cached->sourceVersion)->toBe('PVGIS 5.3 PVGIS-SARAH3 2005–2023');
});

it('caches the optimal angles per point and loss', function (): void {
    PvgisFake::up();

    $first = $this->client->optimalAngles(42.43226, 19.27724);
    $second = $this->client->optimalAngles(42.43226, 19.27724);

    expect(PvgisFake::calls('optimal'))->toBe(1)
        ->and($second)->toEqual($first);
});

it('retries server errors twice', function (): void {
    Http::fakeSequence('re.jrc.ec.europa.eu/*')
        ->push('', 503)
        ->push('', 503)
        ->push(PvgisFake::json('tests/Fixtures/sources/pvgis_roof.json'))
        ->dontFailWhenEmpty();

    $result = $this->client->pvcalc($this->request);

    expect($result->kwhYear)->toBe(1280.4);
    Http::assertSentCount(3);
    Sleep::assertSequence([Sleep::for(500)->milliseconds(), Sleep::for(500)->milliseconds()]);
});

it('retries a rate limited request', function (): void {
    Http::fakeSequence('re.jrc.ec.europa.eu/*')
        ->push('', 429)
        ->push(PvgisFake::json('tests/Fixtures/sources/pvgis_roof.json'))
        ->dontFailWhenEmpty();

    $result = $this->client->pvcalc($this->request);

    expect($result->kwhYear)->toBe(1280.4);
    Http::assertSentCount(2);
});

it('gives up after the second retry', function (): void {
    PvgisFake::up();
    PvgisFake::down();

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(function (SourceUnavailable $e): void {
        expect($e->source)->toBe('pvgis')
            ->and($e->reason)->toStartWith('503');
    });
    Http::assertSentCount(3);

    PvgisFake::up();

    $result = $this->client->pvcalc($this->request);

    expect($result->kwhYear)->toBe(1280.4);
    Http::assertSentCount(4);
});

it('gives up on every PVGIS endpoint after the second retry', function (string $endpoint, Closure $call): void {
    PvgisFake::up();
    PvgisFake::down(502);

    expect(fn () => $call($this->client, $this->request))->toThrow(SourceUnavailable::class, '502');
    expect(PvgisFake::calls($endpoint))->toBe(3);
})->with([
    'PVcalc' => ['PVcalc', fn (PvgisClient $client, PvcalcRequest $request) => $client->pvcalc($request)],
    'printhorizon' => ['printhorizon', fn (PvgisClient $client) => $client->horizon(42.43226, 19.27724)],
    'optimal angles' => ['optimal', fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724)],
]);

it('does not retry a rejected request', function (): void {
    Http::fake(['re.jrc.ec.europa.eu/*' => Http::response(['message' => 'Location over the sea. Please, select another location'], 400)]);

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(SourceUnavailable::class, 'Location over the sea');
    Http::assertSentCount(1);
});

it('keeps at most 200 characters of a rejected body', function (): void {
    Http::fake(['re.jrc.ec.europa.eu/*' => Http::response(str_repeat('x', 1000), 400)]);

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(function (SourceUnavailable $e): void {
        expect($e->reason)->toBe('400: '.str_repeat('x', 200));
    });
});

it('treats a malformed answer as unavailable', function (): void {
    Http::fake(['re.jrc.ec.europa.eu/*' => Http::response('{"outputs": {}}', 200, ['Content-Type' => 'application/json'])]);

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(SourceUnavailable::class);
});

it('treats every unrecognised PVcalc answer as unavailable, without a retry', function (Closure $body): void {
    $answer = $body(PvgisFake::json('tests/Fixtures/sources/pvgis_roof.json'));
    Http::fake(['re.jrc.ec.europa.eu/*' => Http::response($answer, 200, ['Content-Type' => 'application/json'])]);

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(function (SourceUnavailable $e): void {
        expect($e->source)->toBe('pvgis')
            ->and($e->reason)->toStartWith('200: ');
    });
    Http::assertSentCount(1);
})->with([
    'not JSON' => [fn (array $answer): string => '<!DOCTYPE html><title>PVGIS</title>'],
    'a JSON string' => [fn (array $answer): string => '"busy"'],
    'yearly yield missing' => [function (array $answer): array {
        unset($answer['outputs']['totals']['fixed']['E_y']);

        return $answer;
    }],
    'yearly yield not a number' => [function (array $answer): array {
        $answer['outputs']['totals']['fixed']['E_y'] = 'n/a';

        return $answer;
    }],
    'yearly yield not finite' => [function (array $answer): array {
        $answer['outputs']['totals']['fixed']['E_y'] = '1e999';

        return $answer;
    }],
    'yearly yield negative' => [function (array $answer): array {
        $answer['outputs']['totals']['fixed']['E_y'] = -1280.4;

        return $answer;
    }],
    'yearly yield zero' => [function (array $answer): array {
        $answer['outputs']['totals']['fixed']['E_y'] = 0;

        return $answer;
    }],
    'yearly yield that rounds to zero per kWp' => [function (array $answer): array {
        $answer['outputs']['totals']['fixed']['E_y'] = 0.04;

        return $answer;
    }],
    'eleven months' => [function (array $answer): array {
        $answer['outputs']['monthly']['fixed'] = array_slice($answer['outputs']['monthly']['fixed'], 0, 11);

        return $answer;
    }],
    'thirteen months' => [function (array $answer): array {
        $answer['outputs']['monthly']['fixed'][] = $answer['outputs']['monthly']['fixed'][0];

        return $answer;
    }],
    'months out of order' => [function (array $answer): array {
        [$january, $february] = array_slice($answer['outputs']['monthly']['fixed'], 0, 2);
        $answer['outputs']['monthly']['fixed'][0] = $february;
        $answer['outputs']['monthly']['fixed'][1] = $january;

        return $answer;
    }],
    'a monthly yield missing' => [function (array $answer): array {
        $answer['outputs']['monthly']['fixed'][5]['E_m'] = null;

        return $answer;
    }],
    'no radiation database' => [function (array $answer): array {
        unset($answer['inputs']['meteo_data']['radiation_db']);

        return $answer;
    }],
    'no first year' => [function (array $answer): array {
        unset($answer['inputs']['meteo_data']['year_min']);

        return $answer;
    }],
]);

it('treats an unrecognised horizon or optimum as unavailable', function (Closure $call, string $body): void {
    Http::fake(['re.jrc.ec.europa.eu/*' => Http::response($body, 200, ['Content-Type' => 'application/json'])]);

    expect(fn () => $call($this->client))->toThrow(SourceUnavailable::class, '200: ');
})->with([
    'horizon without a profile' => [fn (PvgisClient $client) => $client->horizon(42.43226, 19.27724), '{"outputs": {}}'],
    'horizon point without a height' => [fn (PvgisClient $client) => $client->horizon(42.43226, 19.27724), '{"outputs": {"horizon_profile": [{"A": -180}]}}'],
    'horizon height not finite' => [fn (PvgisClient $client) => $client->horizon(42.43226, 19.27724), '{"outputs": {"horizon_profile": [{"A": -180, "H_hor": "1e999"}, {"A": 0, "H_hor": 1.5}]}}'],
    'optimum without angles' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"outputs": {"totals": {"fixed": {"E_y": 1411.23}}}}'],
    'optimum tilt not a number' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"inputs": {"mounting_system": {"fixed": {"slope": {"value": "n/a"}, "azimuth": {"value": -2}}}}, "outputs": {"totals": {"fixed": {"E_y": 1411.23}}}}'],
    'optimum tilt above 90' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"inputs": {"mounting_system": {"fixed": {"slope": {"value": 95}, "azimuth": {"value": -2}}}}, "outputs": {"totals": {"fixed": {"E_y": 1411.23}}}}'],
    'optimum aspect beyond 180' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"inputs": {"mounting_system": {"fixed": {"slope": {"value": 37}, "azimuth": {"value": -200}}}}, "outputs": {"totals": {"fixed": {"E_y": 1411.23}}}}'],
    'optimum without a yield' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"inputs": {"mounting_system": {"fixed": {"slope": {"value": 37}, "azimuth": {"value": -2}}}}, "outputs": {}}'],
    'optimum yield zero' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"inputs": {"mounting_system": {"fixed": {"slope": {"value": 37}, "azimuth": {"value": -2}}}}, "outputs": {"totals": {"fixed": {"E_y": 0}}}}'],
    'optimum yield that rounds to zero' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, 19.27724), '{"inputs": {"mounting_system": {"fixed": {"slope": {"value": 37}, "azimuth": {"value": -2}}}}, "outputs": {"totals": {"fixed": {"E_y": 0.04}}}}'],
]);

it('does not cache an unrecognised answer', function (): void {
    Http::fakeSequence('re.jrc.ec.europa.eu/*')
        ->push('{"outputs": {}}')
        ->push(PvgisFake::json('tests/Fixtures/sources/pvgis_roof.json'));

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(SourceUnavailable::class);

    $result = $this->client->pvcalc($this->request);

    expect($result->kwhYear)->toBe(1280.4);
    Http::assertSentCount(2);
});

it('treats a lost connection as unavailable', function (): void {
    Http::fake(['re.jrc.ec.europa.eu/*' => Http::failedConnection()]);

    expect(fn () => $this->client->pvcalc($this->request))->toThrow(SourceUnavailable::class);
});

it('retries a lost connection twice', function (): void {
    $attempts = 0;
    Http::fake(['re.jrc.ec.europa.eu/*' => function (Request $request) use (&$attempts) {
        $attempts++;

        return Http::failedConnection()($request);
    }]);

    expect(fn () => $this->client->horizon(42.43226, 19.27724))->toThrow(SourceUnavailable::class, 'connection');
    expect($attempts)->toBe(3);
});

it('refuses a request PVGIS cannot answer without asking it', function (Closure $request): void {
    PvgisFake::up();

    expect(fn () => $this->client->pvcalc($request($this->terrain)))->toThrow(InvalidArgumentException::class);
    Http::assertNothingSent();
})->with([
    'no peak power' => [fn (array $terrain) => new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 0.0, 14.0, $terrain)],
    'negative peak power' => [fn (array $terrain) => new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, -1.0, 14.0, $terrain)],
    'latitude not a number' => [fn (array $terrain) => new PvcalcRequest(NAN, 19.27724, 30.0, 54.0, 1.0, 14.0, $terrain)],
    'infinite tilt' => [fn (array $terrain) => new PvcalcRequest(42.43226, 19.27724, INF, 54.0, 1.0, 14.0, $terrain)],
    '35 horizon values' => [fn (array $terrain) => new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, array_slice($terrain, 0, 35))],
    'horizon value not a number' => [fn (array $terrain) => new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, [NAN, ...array_slice($terrain, 1)])],
]);

it('refuses a point that is not a number without asking PVGIS', function (Closure $call): void {
    PvgisFake::up();

    expect(fn () => $call($this->client))->toThrow(InvalidArgumentException::class);
    Http::assertNothingSent();
})->with([
    'horizon' => [fn (PvgisClient $client) => $client->horizon(NAN, 19.27724)],
    'optimal angles' => [fn (PvgisClient $client) => $client->optimalAngles(42.43226, INF)],
]);

it('needs the system loss to ask for the optimal angles', function (): void {
    PvgisFake::up();
    DB::table('parameters')->where('key', 'system_loss')->update(['value' => null]);
    Cache::forget('voltis.parameters');

    expect(fn () => $this->client->optimalAngles(42.43226, 19.27724))->toThrow(MissingParameter::class, 'system_loss');
    Http::assertNothingSent();
});
