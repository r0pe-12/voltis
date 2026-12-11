<?php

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
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:25:00Z'));
});

/**
 * Fakes the forecast, the satellite and pv-engine with the recorded answers
 * and the pv-engine echo; $overrides replaces the answer of an endpoint.
 *
 * @param  array<string, mixed>  $overrides
 */
function backfillFakeSources(array $overrides = []): void
{
    Http::fake(array_merge([
        'api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecast()),
        'satellite-api.open-meteo.com/v1/archive*' => Http::response(SeriesFixtures::satellite()),
        'pv-engine.test/simulate' => SeriesFixtures::pvEngineEcho(),
    ], $overrides));
}

function backfillRow(int $roofId, string $ts): ?stdClass
{
    return DB::table('hourly_series')
        ->where('roof_id', $roofId)
        ->where('ts', CarbonImmutable::parse($ts)->utc()->format('Y-m-d H:i:sP'))
        ->first();
}

/**
 * @return list<Request>
 */
function backfillRequests(string $prefix): array
{
    return Http::recorded(fn (Request $request): bool => str_starts_with($request->url(), $prefix))
        ->map(fn (array $pair): Request => $pair[0])
        ->values()
        ->all();
}

it('fills the expected and measured hours of the last days for every tracked roof', function () {
    backfillFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();
    $neighbour = SeriesFixtures::roof();

    $this->artisan('voltis:backfill-series', ['--days' => 14])
        ->expectsOutputToContain('2 roofs in 1 cell')
        ->expectsOutputToContain('1416 hours written')
        ->assertSuccessful();

    $forecast = backfillRequests('https://api.open-meteo.com/v1/forecast');
    $satellite = backfillRequests('https://satellite-api.open-meteo.com/v1/archive');
    $oldest = backfillRow($showcase->id, '2026-11-20T11:00:00Z');
    expect(backfillRow($showcase->id, '2026-11-20T10:00:00Z'))->toBeNull()
        ->and($oldest->kwh_expected)->not->toBeNull()
        ->and($oldest->kwh_measured)->not->toBeNull()
        ->and(backfillRow($neighbour->id, '2026-11-25T11:00:00Z')->kwh_measured)->not->toBeNull()
        ->and(backfillRow($showcase->id, '2026-12-05T23:00:00Z')->kwh_expected)->not->toBeNull()
        // A satellite hour Open-Meteo has not processed yet stays empty, never zero.
        ->and(backfillRow($showcase->id, '2026-12-04T10:00:00Z')->kwh_measured)->toBeNull()
        ->and(DB::table('actual_production')->count())->toBe(0)
        ->and($forecast)->toHaveCount(1)
        ->and($forecast[0]['start_date'])->toBe('2026-11-20')
        ->and($forecast[0]['end_date'])->toBe('2026-12-06')
        ->and($satellite)->toHaveCount(1)
        ->and($satellite[0]['start_date'])->toBe('2026-11-20')
        ->and($satellite[0]['end_date'])->toBe('2026-12-04');
});

it('backfills only the given roof', function () {
    backfillFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);

    $this->artisan('voltis:backfill-series', ['--roof' => $showcase->id])->assertSuccessful();

    expect(DB::table('hourly_series')->where('roof_id', $other->id)->count())->toBe(0)
        ->and(backfillRow($showcase->id, '2026-11-21T11:00:00Z')->kwh_measured)->not->toBeNull()
        ->and(backfillRequests('https://satellite-api.open-meteo.com/v1/archive'))->toHaveCount(1);
});

it('keeps an expected hour that is already stored', function () {
    backfillFakeSources();
    $showcase = SeriesFixtures::showcaseRoof();
    DB::table('hourly_series')->insert([
        'roof_id' => $showcase->id,
        'ts' => '2026-12-01 11:00:00+00:00',
        'kwh_expected' => 9.99,
        'updated_at' => now(),
    ]);

    $this->artisan('voltis:backfill-series')->assertSuccessful();

    expect((float) backfillRow($showcase->id, '2026-12-01T11:00:00Z')->kwh_expected)->toBe(9.99);
});

it('fails and names the cell when a source has no answer', function () {
    backfillFakeSources(['satellite-api.open-meteo.com/v1/archive*' => Http::response([], 503)]);
    SeriesFixtures::showcaseRoof();

    $this->artisan('voltis:backfill-series')
        ->expectsOutputToContain('42.4375_19.2875: satellite')
        ->assertFailed();
});

it('refuses a day count outside 1 to 92 without calling any source', function (string $days) {
    Http::fake();
    SeriesFixtures::showcaseRoof();

    $this->artisan('voltis:backfill-series', ['--days' => $days])->assertFailed();

    Http::assertNothingSent();
})->with(['0', '93', 'abc']);

it('refuses a roof the fetch does not track', function () {
    Http::fake();

    $this->artisan('voltis:backfill-series', ['--roof' => 999])->assertFailed();

    Http::assertNothingSent();
});
