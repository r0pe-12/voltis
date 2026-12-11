<?php

use App\Contracts\Data\WeatherHour;
use App\Contracts\PvgisClient;
use App\Exceptions\SourceUnavailable;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function (): void {
    $this->client = app(PvgisClient::class);
    $this->fixture = PvgisFake::json('tests/Feature/Assessment/Fixtures/pvgis_tmy_48h.json');
});

it('maps the TMY hours with the irradiance offset', function (): void {
    $this->travelTo('2026-12-04 10:45:33.250000');
    PvgisFake::up();

    $hours = $this->client->tmy(42.43226, 19.27724);

    $firstRow = $this->fixture['outputs']['tmy_hourly'][0];
    $offset = $this->fixture['inputs']['location']['irradiance_time_offset'];
    $firstTs = CarbonImmutable::createFromFormat('Ymd:Hi', $firstRow['time(UTC)'], 'UTC')
        ->addSeconds((int) round($offset * 3600) + 1800);

    expect($hours)->toHaveCount(48)
        ->and(array_is_list($hours))->toBeTrue()
        ->and($hours)->each->toBeInstanceOf(WeatherHour::class);

    expect($hours[0]->ts->toIso8601String())->toBe($firstTs->toIso8601String())
        ->and($hours[0]->ts->format('Y-m-d\TH:i:s.uP'))->toBe('2013-01-01T00:40:21.000000+00:00')
        ->and($hours[0]->ghi)->toBe((float) $firstRow['G(h)'])
        ->and($hours[0]->dni)->toBe((float) $firstRow['Gb(n)'])
        ->and($hours[0]->dhi)->toBe((float) $firstRow['Gd(h)'])
        ->and($hours[0]->tempC)->toBe((float) $firstRow['T2m'])
        ->and($hours[0]->windMs)->toBe((float) $firstRow['WS10m'])
        ->and([$hours[0]->ghi, $hours[0]->dni, $hours[0]->dhi, $hours[0]->tempC, $hours[0]->windMs])->toBe([0.0, 0.0, 0.0, 0.19, 1.79]);

    expect($hours[10]->ts->format('Y-m-d\TH:i:s.uP'))->toBe('2013-01-01T10:40:21.000000+00:00')
        ->and([$hours[10]->ghi, $hours[10]->dni, $hours[10]->dhi, $hours[10]->tempC, $hours[10]->windMs])->toBe([416.0, 839.7, 74.0, 9.91, 0.28])
        ->and($hours[47]->ts->format('Y-m-d\TH:i:s.uP'))->toBe('2013-01-02T23:40:21.000000+00:00');

    [$sent] = Http::recorded()->sole();

    expect($sent->method())->toBe('GET')
        ->and(strtok($sent->url(), '?'))->toBe('https://re.jrc.ec.europa.eu/api/v5_3/tmy')
        ->and(PvgisFake::query($sent))->toEqual([
            'lat' => '42.432260',
            'lon' => '19.277240',
            'usehorizon' => '1',
            'outputformat' => 'json',
        ]);
});

it('refuses a TMY without the offset', function (): void {
    $answer = $this->fixture;
    unset($answer['inputs']['location']['irradiance_time_offset']);
    Http::fake(['re.jrc.ec.europa.eu/api/v5_3/tmy*' => Http::response($answer)]);

    expect(fn () => $this->client->tmy(42.43226, 19.27724))->toThrow(function (SourceUnavailable $e): void {
        expect($e->source)->toBe('pvgis')
            ->and($e->reason)->toBe('tmy without irradiance_time_offset');
    });
    Http::assertSentCount(1);
});

it('asks PVGIS for the TMY every time', function (): void {
    PvgisFake::up();

    $this->client->tmy(42.43226, 19.27724);
    $this->client->tmy(42.43226, 19.27724);

    expect(PvgisFake::calls('tmy'))->toBe(2);
});

it('gives up on the TMY after the second retry', function (): void {
    Sleep::fake();
    PvgisFake::up();
    PvgisFake::down(502);

    expect(fn () => $this->client->tmy(42.43226, 19.27724))->toThrow(function (SourceUnavailable $e): void {
        expect($e->source)->toBe('pvgis')
            ->and($e->reason)->toStartWith('502');
    });
    expect(PvgisFake::calls('tmy'))->toBe(3);
});

it('treats every unrecognised TMY answer as unavailable, without a retry', function (Closure $body): void {
    Http::fake(['re.jrc.ec.europa.eu/api/v5_3/tmy*' => Http::response($body($this->fixture), 200, ['Content-Type' => 'application/json'])]);

    expect(fn () => $this->client->tmy(42.43226, 19.27724))->toThrow(function (SourceUnavailable $e): void {
        expect($e->source)->toBe('pvgis')
            ->and($e->reason)->toStartWith('200: ');
    });
    Http::assertSentCount(1);
})->with([
    'not JSON' => [fn (array $answer): string => '<!DOCTYPE html><title>PVGIS</title>'],
    'offset not a number' => [function (array $answer): array {
        $answer['inputs']['location']['irradiance_time_offset'] = 'n/a';

        return $answer;
    }],
    'offset not finite' => [function (array $answer): array {
        $answer['inputs']['location']['irradiance_time_offset'] = '1e999';

        return $answer;
    }],
    'offset beyond an hour' => [function (array $answer): array {
        $answer['inputs']['location']['irradiance_time_offset'] = 1.5;

        return $answer;
    }],
    'no hours' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'] = [];

        return $answer;
    }],
    'hours missing' => [function (array $answer): array {
        unset($answer['outputs']['tmy_hourly']);

        return $answer;
    }],
    'an hour that is not an object' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][3] = 'n/a';

        return $answer;
    }],
    'time missing' => [function (array $answer): array {
        unset($answer['outputs']['tmy_hourly'][3]['time(UTC)']);

        return $answer;
    }],
    'time in another format' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][3]['time(UTC)'] = '2013-01-01 03:00';

        return $answer;
    }],
    'time that overflows' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][3]['time(UTC)'] = '20130132:2500';

        return $answer;
    }],
    'global irradiance negative' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][10]['G(h)'] = -1;

        return $answer;
    }],
    'direct irradiance not a number' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][10]['Gb(n)'] = 'n/a';

        return $answer;
    }],
    'diffuse irradiance not finite' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][10]['Gd(h)'] = '1e999';

        return $answer;
    }],
    'temperature missing' => [function (array $answer): array {
        unset($answer['outputs']['tmy_hourly'][10]['T2m']);

        return $answer;
    }],
    'wind negative' => [function (array $answer): array {
        $answer['outputs']['tmy_hourly'][10]['WS10m'] = -0.5;

        return $answer;
    }],
]);

it('refuses a point that is not finite without asking PVGIS', function (): void {
    PvgisFake::up();

    expect(fn () => $this->client->tmy(NAN, 19.27724))->toThrow(InvalidArgumentException::class);
    Http::assertNothingSent();
});
