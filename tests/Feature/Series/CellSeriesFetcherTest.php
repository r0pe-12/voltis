<?php

use App\Contracts\Data\FetchReport;
use App\Exceptions\MissingParameter;
use App\Jobs\FetchHourlySeries;
use App\Models\Roof;
use App\Services\Series\CellSeriesFetcher;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Sleep;
use Tests\Feature\Series\SeriesFixtures;

beforeEach(function () {
    Sleep::fake();
    config(['voltis.pv_engine_url' => 'http://pv-engine.test']);
    $this->seed(ParametersSeeder::class);
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:25:00Z'));
});

/**
 * Fakes the forecast, the satellite and pv-engine with the recorded answers
 * and the pv-engine echo; $overrides replaces the answer of an endpoint.
 *
 * @param  array<string, mixed>  $overrides
 */
function fetcherFakeSources(array $overrides = []): void
{
    Http::fake(array_merge([
        'api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecast()),
        'satellite-api.open-meteo.com/v1/archive*' => Http::response(SeriesFixtures::satellite()),
        'pv-engine.test/simulate' => SeriesFixtures::pvEngineEcho(),
    ], $overrides));
}

/**
 * The recorded requests whose URL starts with $prefix, in the order sent.
 *
 * @return list<Request>
 */
function fetcherRequests(string $prefix): array
{
    return Http::recorded(fn (Request $request): bool => str_starts_with($request->url(), $prefix))
        ->map(fn (array $pair): Request => $pair[0])
        ->values()
        ->all();
}

/**
 * @return list<Request>
 */
function fetcherForecastRequests(): array
{
    return fetcherRequests('https://api.open-meteo.com/v1/forecast');
}

/**
 * @return list<Request>
 */
function fetcherSatelliteRequests(): array
{
    return fetcherRequests('https://satellite-api.open-meteo.com/v1/archive');
}

/**
 * @return list<Request>
 */
function fetcherSimulateRequests(): array
{
    return fetcherRequests('http://pv-engine.test/simulate');
}

/**
 * The stored row of a roof hour, or null.
 */
function fetcherRow(int $roofId, string $ts): ?stdClass
{
    return DB::table('hourly_series')
        ->where('roof_id', $roofId)
        ->where('ts', CarbonImmutable::parse($ts)->utc()->format('Y-m-d H:i:sP'))
        ->first();
}

/**
 * The weather hour of a cell in a recorded pv-engine request.
 *
 * @return array<string, mixed>|null
 */
function fetcherSentHour(Request $request, string $cell, string $ts): ?array
{
    return collect($request['series'][$cell])->firstWhere('ts', $ts);
}

function fetcherAt(string $moment): CarbonImmutable
{
    return CarbonImmutable::parse($moment);
}

it('fills expected and measured hours for the showcase roof', function () {
    fetcherFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();

    $report = app(CellSeriesFetcher::class)->run();

    $now = fetcherAt('2026-12-04T10:25:00Z');
    $current = fetcherRow($showcase->id, '2026-12-04T10:00:00Z');
    $past = fetcherRow($showcase->id, '2026-12-03T11:00:00Z');
    $showcase->refresh();
    expect($report)->toBeInstanceOf(FetchReport::class)
        ->and($report->cells)->toBe(1)
        ->and($report->roofs)->toBe(1)
        ->and($report->hoursWritten)->toBe(407)
        ->and($report->failedCells)->toBe([])
        ->and($report->finishedAt->equalTo($now))->toBeTrue()
        ->and(DB::table('hourly_series')->where('roof_id', $showcase->id)->count())->toBe(384)
        ->and($current->kwh_expected)->toEqualWithDelta(0.357, 0.001)
        ->and($current->kwh_measured)->toBeNull()
        ->and($past->kwh_expected)->toEqualWithDelta(0.411, 0.001)
        ->and($past->kwh_measured)->toEqualWithDelta(0.4312, 0.001)
        ->and($showcase->forecast_fetched_at?->equalTo($now))->toBeTrue()
        ->and($showcase->satellite_fetched_at?->equalTo($now))->toBeTrue();
});

it('calls open-meteo once for all cells and the satellite once per cell', function () {
    fetcherFakeSources(['api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecastForLocations(2))]);
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);
    $neighbour = SeriesFixtures::roof();

    $report = app(CellSeriesFetcher::class)->run();

    $forecast = fetcherForecastRequests();
    $satellite = fetcherSatelliteRequests();
    expect($forecast)->toHaveCount(1)
        ->and($satellite)->toHaveCount(2)
        ->and(fetcherSimulateRequests())->toHaveCount(2)
        ->and(fetcherRow($other->id, '2026-12-04T10:00:00Z')->temp_c)->toEqualWithDelta(17.3, 0.001)
        ->and($report->cells)->toBe(2)
        ->and($report->roofs)->toBe(3)
        // Stricter: the cells go to Open-Meteo in the order of their first roof.
        ->and($forecast[0]['latitude'])->toBe('42.4375,42.4625')
        ->and($forecast[0]['longitude'])->toBe('19.2875,19.2625')
        ->and([$satellite[0]['latitude'], $satellite[1]['latitude']])->toBe(['42.4375', '42.4625'])
        ->and(fetcherRow($showcase->id, '2026-12-04T10:00:00Z')->temp_c)->toEqualWithDelta(7.3, 0.001)
        ->and(fetcherRow($neighbour->id, '2026-12-04T10:00:00Z')->temp_c)->toEqualWithDelta(7.3, 0.001)
        ->and($report->failedCells)->toBe([])
        ->and($report->hoursWritten)->toBe(3 * 384 + 3 * 23);
});

it('keeps the satellite layer when the forecast fails', function () {
    fetcherFakeSources(['api.open-meteo.com/v1/forecast*' => Http::sequence()
        ->push(SeriesFixtures::forecast())
        ->pushStatus(503)
        ->pushStatus(503)
        ->pushStatus(503)]);
    $showcase = SeriesFixtures::showcaseRoof();
    $this->travelTo(fetcherAt('2026-12-04T09:25:00Z'));
    app(CellSeriesFetcher::class)->run();
    $simulatedBefore = count(fetcherSimulateRequests());

    $this->travelTo(fetcherAt('2026-12-04T10:25:00Z'));
    $report = app(CellSeriesFetcher::class)->run();

    $simulated = array_slice(fetcherSimulateRequests(), $simulatedBefore);
    $showcase->refresh();
    expect($report->failedCells)->toBe(['42.4375_19.2875' => ['forecast']])
        ->and($showcase->forecast_fetched_at?->equalTo(fetcherAt('2026-12-04T09:25:00Z')))->toBeTrue()
        ->and($showcase->satellite_fetched_at?->equalTo(fetcherAt('2026-12-04T10:25:00Z')))->toBeTrue()
        ->and($simulated)->toHaveCount(1)
        ->and($simulated[0]['series']['42.4375_19.2875'])->toHaveCount(23)
        // The recorded forecast has 4.9 °C at 2026-12-04T09:00, stored by the first run.
        ->and(fetcherSentHour($simulated[0], '42.4375_19.2875', '2026-12-04T09:00:00Z')['temp'])->toEqualWithDelta(4.9, 0.001)
        // Stricter: three forecast attempts in the second run, 23 satellite rows written.
        ->and(fetcherForecastRequests())->toHaveCount(4)
        ->and($report->hoursWritten)->toBe(23)
        ->and(fetcherRow($showcase->id, '2026-12-04T09:00:00Z')->kwh_measured)->toEqualWithDelta(0.3177, 0.001);
});

it('stores the weather but not the kwh when pv-engine is down', function () {
    fetcherFakeSources(['pv-engine.test/simulate' => Http::response(['detail' => 'unavailable'], 503)]);
    $showcase = SeriesFixtures::showcaseRoof();

    $report = app(CellSeriesFetcher::class)->run();

    $showcase->refresh();
    expect(DB::table('hourly_series')->whereNotNull('ghi_f')->count())->toBe(384)
        ->and(DB::table('hourly_series')->whereNotNull('ghi_s')->count())->toBe(23)
        ->and(DB::table('hourly_series')->whereNotNull('kwh_expected')->count())->toBe(0)
        ->and(DB::table('hourly_series')->whereNotNull('kwh_measured')->count())->toBe(0)
        ->and($showcase->forecast_fetched_at)->toBeNull()
        ->and($showcase->satellite_fetched_at)->toBeNull()
        ->and($report->failedCells)->toBe(['42.4375_19.2875' => ['forecast', 'satellite']])
        // Stricter: both layers tried pv-engine three times; the weather rows still count.
        ->and(fetcherSimulateRequests())->toHaveCount(6)
        ->and($report->hoursWritten)->toBe(407);
});

it('skips a roof without a horizon and computes the rest', function () {
    fetcherFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();
    $bez = SeriesFixtures::roof(['horizon_json' => null]);

    $report = app(CellSeriesFetcher::class)->run();

    $bez->refresh();
    $simulated = fetcherSimulateRequests();
    expect($report->cells)->toBe(1)
        ->and($report->roofs)->toBe(1)
        ->and($report->failedCells)->toBe([])
        ->and(DB::table('hourly_series')->where('roof_id', $bez->id)->count())->toBe(0)
        ->and($bez->forecast_fetched_at)->toBeNull()
        ->and($bez->satellite_fetched_at)->toBeNull()
        ->and($simulated)->toHaveCount(2);

    foreach ($simulated as $request) {
        expect(array_column($request['roofs'], 'id'))->toBe([(string) $showcase->id]);
    }
});

it('does nothing without tracked roofs', function (?Roof $roof) {
    fetcherFakeSources();

    $report = app(CellSeriesFetcher::class)->run();

    expect($report->cells)->toBe(0)
        ->and($report->roofs)->toBe(0)
        ->and($report->hoursWritten)->toBe(0)
        ->and($report->failedCells)->toBe([])
        ->and($report->finishedAt->equalTo(fetcherAt('2026-12-04T10:25:00Z')))->toBeTrue();
    Http::assertNothingSent();
})->with([
    'without roofs' => [fn (): ?Roof => null],
    'with only a roof without a horizon' => [fn (): Roof => SeriesFixtures::roof(['horizon_json' => null])],
]);

it('runs from the hourly job', function () {
    fetcherFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();

    FetchHourlySeries::dispatchSync();

    expect(DB::table('hourly_series')->where('roof_id', $showcase->id)->count())->toBe(384);
});

// Stricter tests beyond the brief.

it('sends the roofs, the parameters and the weather of each layer to pv-engine', function () {
    fetcherFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();

    app(CellSeriesFetcher::class)->run();

    [$forecast, $satellite] = fetcherSimulateRequests();
    $roof = $forecast['roofs'][0];
    $satelliteHour = fetcherSentHour($satellite, '42.4375_19.2875', '2026-12-03T11:00:00Z');
    expect($forecast['model'])->toEqual(['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84])
        ->and($forecast['roofs'])->toHaveCount(1)
        ->and($roof['id'])->toBe((string) $showcase->id)
        ->and($roof['cell'])->toBe('42.4375_19.2875')
        ->and($roof['gamma_pdc'])->toEqualWithDelta(-0.0029, 0.000001)
        ->and($roof['loss'])->toEqualWithDelta(0.14, 0.000001)
        ->and($roof['horizon'])->toEqual(SeriesFixtures::terrain36())
        ->and(array_keys($forecast['series']))->toBe(['42.4375_19.2875'])
        ->and($forecast['series']['42.4375_19.2875'])->toHaveCount(384)
        ->and(fetcherSentHour($forecast, '42.4375_19.2875', '2026-12-04T10:00:00Z'))
        ->toEqual(['ts' => '2026-12-04T10:00:00Z', 'ghi' => 357, 'dni' => 635.9, 'dhi' => 103, 'temp' => 7.3, 'wind' => 0.98])
        ->and($satellite['roofs'])->toEqual($forecast['roofs'])
        ->and($satellite['model'])->toEqual($forecast['model'])
        ->and(array_keys($satellite['series']))->toBe(['42.4375_19.2875'])
        ->and($satellite['series']['42.4375_19.2875'])->toHaveCount(23)
        ->and($satellite['series']['42.4375_19.2875'][0]['ts'])->toBe('2026-12-03T11:00:00Z')
        ->and($satellite['series']['42.4375_19.2875'][22]['ts'])->toBe('2026-12-04T09:00:00Z')
        ->and($satelliteHour['ghi'])->toEqualWithDelta(431.2, 0.001)
        ->and($satelliteHour['dni'])->toEqualWithDelta(799.1, 0.001)
        ->and($satelliteHour['dhi'])->toEqualWithDelta(89.5, 0.001)
        ->and($satelliteHour['temp'])->toEqualWithDelta(10.3, 0.001)
        ->and($satelliteHour['wind'])->toEqualWithDelta(1.12, 0.001);
});

it('neither sends nor writes a satellite hour without a stored temperature', function () {
    $forecast = SeriesFixtures::forecast();
    $forecast['hourly']['temperature_2m'][array_search('2026-12-04T09:00', $forecast['hourly']['time'], true)] = null;
    fetcherFakeSources(['api.open-meteo.com/v1/forecast*' => Http::response($forecast)]);
    $showcase = SeriesFixtures::showcaseRoof();

    $report = app(CellSeriesFetcher::class)->run();

    [, $satellite] = fetcherSimulateRequests();
    expect($satellite['series']['42.4375_19.2875'])->toHaveCount(22)
        ->and(fetcherSentHour($satellite, '42.4375_19.2875', '2026-12-04T09:00:00Z'))->toBeNull()
        ->and(fetcherRow($showcase->id, '2026-12-04T09:00:00Z'))->toBeNull()
        ->and(DB::table('hourly_series')->whereNotNull('ghi_s')->count())->toBe(22)
        ->and($report->hoursWritten)->toBe(383 + 22)
        ->and($report->failedCells)->toBe([]);
});

it('keeps the other cells when the satellite of one cell fails', function () {
    fetcherFakeSources([
        'api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecastForLocations(2)),
        'satellite-api.open-meteo.com/v1/archive*' => fn (Request $request) => $request['latitude'] === '42.4625'
            ? Http::response(['error' => true], 503)
            : Http::response(SeriesFixtures::satellite()),
    ]);
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);

    $report = app(CellSeriesFetcher::class)->run();

    [$forecast, $satellite] = fetcherSimulateRequests();
    $showcase->refresh();
    $other->refresh();
    $now = fetcherAt('2026-12-04T10:25:00Z');
    expect($report->failedCells)->toBe(['42.4625_19.2625' => ['satellite']])
        ->and(fetcherSatelliteRequests())->toHaveCount(4)
        ->and(array_keys($forecast['series']))->toBe(['42.4375_19.2875', '42.4625_19.2625'])
        ->and(array_keys($satellite['series']))->toBe(['42.4375_19.2875'])
        ->and(array_column($satellite['roofs'], 'id'))->toBe([(string) $showcase->id])
        ->and($showcase->satellite_fetched_at?->equalTo($now))->toBeTrue()
        ->and($other->forecast_fetched_at?->equalTo($now))->toBeTrue()
        ->and($other->satellite_fetched_at)->toBeNull()
        ->and(DB::table('hourly_series')->where('roof_id', $other->id)->whereNotNull('ghi_s')->count())->toBe(0)
        ->and(DB::table('hourly_series')->where('roof_id', $showcase->id)->whereNotNull('kwh_measured')->count())->toBe(23);
});

it('fails both layers of a cell whose forecast has no hours and computes the others', function () {
    $locations = SeriesFixtures::forecastForLocations(2);
    $locations[1]['hourly']['temperature_2m'] = array_fill(0, 384, null);
    fetcherFakeSources(['api.open-meteo.com/v1/forecast*' => Http::response($locations)]);
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);

    $report = app(CellSeriesFetcher::class)->run();

    $simulated = fetcherSimulateRequests();
    $other->refresh();
    expect($report->failedCells)->toBe(['42.4625_19.2625' => ['forecast', 'satellite']])
        ->and($report->cells)->toBe(2)
        ->and($report->roofs)->toBe(2)
        ->and($report->hoursWritten)->toBe(407)
        ->and(fetcherSatelliteRequests())->toHaveCount(2)
        ->and($simulated)->toHaveCount(2)
        ->and(array_keys($simulated[0]['series']))->toBe(['42.4375_19.2875'])
        ->and(array_column($simulated[0]['roofs'], 'id'))->toBe([(string) $showcase->id])
        ->and(array_keys($simulated[1]['series']))->toBe(['42.4375_19.2875'])
        ->and(DB::table('hourly_series')->where('roof_id', $other->id)->count())->toBe(0)
        ->and($other->forecast_fetched_at)->toBeNull()
        ->and($other->satellite_fetched_at)->toBeNull();
});

it('stops before any request when a parameter is missing', function () {
    fetcherFakeSources();
    SeriesFixtures::showcaseRoof();
    DB::table('parameters')->where('key', 'gamma_pdc')->delete();

    expect(fn () => app(CellSeriesFetcher::class)->run())->toThrow(MissingParameter::class, 'gamma_pdc');

    Http::assertNothingSent();
    expect(DB::table('hourly_series')->count())->toBe(0);
});

it('does not read the parameters without tracked roofs', function () {
    fetcherFakeSources();
    DB::table('parameters')->delete();

    $report = app(CellSeriesFetcher::class)->run();

    expect($report->roofs)->toBe(0);
    Http::assertNothingSent();
});

it('logs a failed pv-engine layer with its cells and the report', function () {
    Log::spy();
    fetcherFakeSources(['pv-engine.test/simulate' => Http::response(['detail' => 'unavailable'], 503)]);
    SeriesFixtures::showcaseRoof();

    app(CellSeriesFetcher::class)->run();

    foreach (['forecast', 'satellite'] as $layer) {
        Log::shouldHaveReceived('warning')
            ->with('series.layer_failed', Mockery::on(fn (array $context): bool => $context['layer'] === $layer
                && $context['cells'] === ['42.4375_19.2875']
                && str_starts_with($context['reason'], 'Source [pv-engine] is unavailable: HTTP 503')))
            ->once();
    }

    Log::shouldHaveReceived('info')
        ->with('series.fetch', Mockery::on(fn (array $context): bool => $context['cells'] === 1
            && $context['roofs'] === 1
            && $context['hours_written'] === 407
            && $context['failed_cells'] === ['42.4375_19.2875' => ['forecast', 'satellite']]
            && $context['finished_at'] === '2026-12-04T10:25:00Z'))
        ->once();
});

it('logs a failed forecast for all cells and a failed satellite for its cell', function () {
    Log::spy();
    fetcherFakeSources([
        'api.open-meteo.com/v1/forecast*' => Http::response(['error' => true], 503),
        'satellite-api.open-meteo.com/v1/archive*' => fn (Request $request) => $request['latitude'] === '42.4625'
            ? Http::response(['error' => true], 503)
            : Http::response(SeriesFixtures::satellite()),
    ]);
    SeriesFixtures::showcaseRoof();
    SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);

    $report = app(CellSeriesFetcher::class)->run();

    Log::shouldHaveReceived('warning')
        ->with('series.layer_failed', Mockery::on(fn (array $context): bool => $context['layer'] === 'forecast'
            && $context['cells'] === ['42.4375_19.2875', '42.4625_19.2625']
            && str_starts_with($context['reason'], 'Source [open-meteo-forecast] is unavailable: HTTP 503')))
        ->once();
    Log::shouldHaveReceived('warning')
        ->with('series.layer_failed', Mockery::on(fn (array $context): bool => $context['layer'] === 'satellite'
            && $context['cells'] === ['42.4625_19.2625']
            && str_starts_with($context['reason'], 'Source [open-meteo-satellite] is unavailable: HTTP 503')))
        ->once();
    Http::assertNotSent(fn (Request $request): bool => str_starts_with($request->url(), 'http://pv-engine.test'));
    expect($report->failedCells)->toBe([
        '42.4375_19.2875' => ['forecast', 'satellite'],
        '42.4625_19.2625' => ['forecast', 'satellite'],
    ])
        ->and($report->hoursWritten)->toBe(0)
        ->and(DB::table('hourly_series')->count())->toBe(0);
});
