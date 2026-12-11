<?php

use App\Contracts\Data\RadiationHour;
use App\Contracts\Data\WeatherHour;
use App\Services\Series\HourlySeriesWriter;
use App\Services\Series\TrackedRoof;
use App\Services\Series\TrackedRoofRepository;
use App\Services\Sources\PvEngine\PvEngineWire;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Series\SeriesFixtures;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:25:00Z'));
    $this->now = CarbonImmutable::parse('2026-12-04T10:25:00Z');
});

/**
 * The tracked roofs, as the fetch reads them.
 *
 * @return Collection<int, TrackedRoof>
 */
function writerRoofs(): Collection
{
    return app(TrackedRoofRepository::class)->tracked();
}

/**
 * The recorded Open-Meteo forecast as WeatherHour (384 hours), with $ghiDelta
 * added to every GHI.
 *
 * @return list<WeatherHour>
 */
function writerForecastHours(float $ghiDelta = 0.0): array
{
    $hourly = SeriesFixtures::forecast()['hourly'];
    $hours = [];

    foreach ($hourly['time'] as $i => $time) {
        $hours[] = new WeatherHour(
            CarbonImmutable::createFromFormat('Y-m-d\TH:i', $time, 'UTC'),
            (float) $hourly['shortwave_radiation'][$i] + $ghiDelta,
            (float) $hourly['direct_normal_irradiance'][$i],
            (float) $hourly['diffuse_radiation'][$i],
            (float) $hourly['temperature_2m'][$i],
            (float) $hourly['wind_speed_10m'][$i],
        );
    }

    return $hours;
}

/**
 * The recorded Open-Meteo satellite radiation as RadiationHour, for
 * $from < ts ≤ $to, without the hours that are not processed yet (null).
 *
 * @return list<RadiationHour>
 */
function writerSatelliteHours(string $from, string $to): array
{
    $hourly = SeriesFixtures::satellite()['hourly'];
    $from = CarbonImmutable::parse($from);
    $to = CarbonImmutable::parse($to);
    $hours = [];

    foreach ($hourly['time'] as $i => $time) {
        $ts = CarbonImmutable::createFromFormat('Y-m-d\TH:i', $time, 'UTC');
        $values = [$hourly['shortwave_radiation'][$i], $hourly['direct_normal_irradiance'][$i], $hourly['diffuse_radiation'][$i]];

        if (in_array(null, $values, true) || $ts->lessThanOrEqualTo($from) || $ts->greaterThan($to)) {
            continue;
        }

        $hours[] = new RadiationHour($ts, (float) $values[0], (float) $values[1], (float) $values[2]);
    }

    return $hours;
}

/**
 * kWh of every hour for each roof: GHI / 1000, or $kwh when given.
 *
 * @param  list<int>  $roofIds
 * @param  list<WeatherHour|RadiationHour>  $hours
 * @return array<int, array<string, float>>
 */
function writerKwh(array $roofIds, array $hours, ?float $kwh = null): array
{
    $byHour = [];

    foreach ($hours as $hour) {
        $byHour[PvEngineWire::timestamp($hour->ts)] = $kwh ?? $hour->ghi / 1000;
    }

    return array_fill_keys($roofIds, $byHour);
}

/**
 * The stored row of a roof hour, or null.
 */
function writerRow(int $roofId, string $ts): ?stdClass
{
    return DB::table('hourly_series')
        ->where('roof_id', $roofId)
        ->where('ts', CarbonImmutable::parse($ts)->utc()->format('Y-m-d H:i:sP'))
        ->first();
}

it('writes forecast weather and expected kwh per roof hour', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();

    $sent = app(HourlySeriesWriter::class)->writeForecast(
        writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now,
    );

    $row = writerRow($showcase->id, '2026-12-04T10:00:00Z');
    expect($sent)->toBe(384)
        ->and(DB::table('hourly_series')->where('roof_id', $showcase->id)->count())->toBe(384)
        ->and($row->ghi_f)->toEqualWithDelta(357, 0.001)
        ->and($row->dni_f)->toEqualWithDelta(635.9, 0.001)
        ->and($row->dhi_f)->toEqualWithDelta(103, 0.001)
        ->and($row->temp_c)->toEqualWithDelta(7.3, 0.001)
        ->and($row->wind_ms)->toEqualWithDelta(0.98, 0.001)
        ->and($row->kwh_expected)->toEqualWithDelta(0.357, 0.001)
        ->and($row->ghi_s)->toBeNull()
        ->and($row->dni_s)->toBeNull()
        ->and($row->dhi_s)->toBeNull()
        ->and($row->kwh_measured)->toBeNull()
        ->and(CarbonImmutable::parse($row->updated_at)->equalTo($this->now))->toBeTrue();
});

it('keeps the expected kwh of hours that already passed', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now);

    $sent = $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours, 9.0), $this->now);

    expect($sent)->toBe(37)
        ->and(writerRow($showcase->id, '2026-12-04T10:00:00Z')->kwh_expected)->toEqualWithDelta(0.357, 0.001)
        ->and(writerRow($showcase->id, '2026-12-04T11:00:00Z')->kwh_expected)->toEqualWithDelta(9.0, 0.001)
        ->and(DB::table('hourly_series')->where('ts', '<=', '2026-12-04 10:25:00+00:00')->where('kwh_expected', 9.0)->count())->toBe(0)
        ->and(DB::table('hourly_series')->where('ts', '>', '2026-12-04 10:25:00+00:00')->where('kwh_expected', 9.0)->count())->toBe(37);
});

it('fills a past hour whose expected kwh is still empty', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], null, $this->now);

    expect(writerRow($showcase->id, '2026-12-04T10:00:00Z')->kwh_expected)->toBeNull();

    $sent = $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now);

    expect($sent)->toBe(384)
        ->and(writerRow($showcase->id, '2026-12-04T10:00:00Z')->kwh_expected)->toEqualWithDelta(0.357, 0.001);
});

it('stores weather without touching expected kwh when pv-engine is down', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now);
    $future = array_values(array_filter(
        writerForecastHours(ghiDelta: 1.0),
        fn (WeatherHour $hour): bool => $hour->ts->greaterThan($this->now),
    ));

    $sent = $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $future], null, $this->now);

    $row = writerRow($showcase->id, '2026-12-04T11:00:00Z');
    expect($sent)->toBe(37)
        ->and($row->ghi_f)->toEqualWithDelta(390, 0.001)
        ->and($row->kwh_expected)->toEqualWithDelta(0.389, 0.001);
});

it('writes satellite columns without clearing the forecast', function (string $order) {
    $showcase = SeriesFixtures::showcaseRoof();
    $forecast = writerForecastHours();
    $satellite = writerSatelliteHours('2026-12-03T10:00:00Z', '2026-12-04T10:00:00Z');
    $writer = app(HourlySeriesWriter::class);
    $writeForecast = fn (): int => $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $forecast], writerKwh([$showcase->id], $forecast), $this->now);
    $writeSatellite = fn (): int => $writer->writeSatellite(writerRoofs(), ['42.4375_19.2875' => $satellite], writerKwh([$showcase->id], $satellite), $this->now);

    $sent = $order === 'forecast first'
        ? [$writeForecast(), $writeSatellite()]
        : array_reverse([$writeSatellite(), $writeForecast()]);

    $row = writerRow($showcase->id, '2026-12-03T11:00:00Z');
    expect($satellite)->toHaveCount(23)
        ->and($sent)->toBe([384, 23])
        ->and($row->ghi_f)->toEqualWithDelta(411, 0.001)
        ->and($row->kwh_expected)->toEqualWithDelta(0.411, 0.001)
        ->and($row->ghi_s)->toEqualWithDelta(431.2, 0.001)
        ->and($row->dni_s)->toEqualWithDelta(799.1, 0.001)
        ->and($row->dhi_s)->toEqualWithDelta(89.5, 0.001)
        ->and($row->kwh_measured)->toEqualWithDelta(0.4312, 0.001)
        ->and(DB::table('hourly_series')->whereNotNull('ghi_s')->count())->toBe(23)
        ->and(DB::table('hourly_series')->whereNotNull('ghi_f')->count())->toBe(384);
})->with(['forecast first', 'satellite first']);

it('stores hours at the right instant when the session is not in utc', function () {
    DB::statement("SET TIME ZONE 'Europe/Podgorica'");
    $showcase = SeriesFixtures::showcaseRoof();
    $hour = new WeatherHour(CarbonImmutable::parse('2026-12-04T10:00:00Z'), 357.0, 635.9, 103.0, 7.3, 0.98);
    $writer = app(HourlySeriesWriter::class);

    $first = $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => [$hour]], writerKwh([$showcase->id], [$hour]), $this->now);

    expect($first)->toBe(1)
        ->and((int) DB::scalar('select extract(epoch from ts) from hourly_series'))->toBe(1796378400)
        ->and((int) DB::scalar('select extract(epoch from updated_at) from hourly_series'))->toBe($this->now->getTimestamp());

    $second = $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => [$hour]], writerKwh([$showcase->id], [$hour], 9.0), $this->now);

    expect($second)->toBe(0)
        ->and(DB::table('hourly_series')->count())->toBe(1)
        ->and((float) DB::scalar('select kwh_expected from hourly_series'))->toEqualWithDelta(0.357, 0.001);
});

it('returns stored temperature and wind for a cell', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now);

    $weather = $writer->storedWeather(
        ['42.4375_19.2875' => [$showcase->id]],
        CarbonImmutable::parse('2026-12-03T10:00:00Z'),
        CarbonImmutable::parse('2026-12-04T10:00:00Z'),
    );

    expect($weather)->toHaveKeys(['42.4375_19.2875'])
        ->and($weather['42.4375_19.2875'])->toHaveCount(24)
        ->and(array_key_first($weather['42.4375_19.2875']))->toBe('2026-12-03T11:00:00Z')
        ->and(array_key_last($weather['42.4375_19.2875']))->toBe('2026-12-04T10:00:00Z')
        ->and($weather['42.4375_19.2875']['2026-12-03T11:00:00Z']['temp'])->toEqualWithDelta(10.3, 0.001)
        ->and($weather['42.4375_19.2875']['2026-12-03T11:00:00Z']['wind'])->toEqualWithDelta(1.12, 0.001);
});

it('touches only the given roofs', function () {
    $a = SeriesFixtures::showcaseRoof();
    $b = SeriesFixtures::roof();
    $writer = app(HourlySeriesWriter::class);

    $writer->touch([$a->id], 'forecast_fetched_at', $this->now);

    expect($a->fresh()->forecast_fetched_at->equalTo(CarbonImmutable::parse('2026-12-04T10:25:00Z')))->toBeTrue()
        ->and($a->fresh()->satellite_fetched_at)->toBeNull()
        ->and($b->fresh()->forecast_fetched_at)->toBeNull()
        ->and($b->fresh()->satellite_fetched_at)->toBeNull();

    expect(fn () => $writer->touch([$a->id], 'grid_cell', $this->now))->toThrow(InvalidArgumentException::class);
    expect($a->fresh()->grid_cell)->toBe('42.4375_19.2875');
});

it('freezes the past hours of each roof on its own', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $roofs = writerRoofs();
    $writer->writeForecast($roofs->where('id', $showcase->id)->values(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now);

    $sent = $writer->writeForecast($roofs, ['42.4375_19.2875' => $hours], writerKwh([$showcase->id, $other->id], $hours, 9.0), $this->now);

    expect($sent)->toBe(37 + 384)
        ->and(writerRow($showcase->id, '2026-12-04T10:00:00Z')->kwh_expected)->toEqualWithDelta(0.357, 0.001)
        ->and(writerRow($other->id, '2026-12-04T10:00:00Z')->kwh_expected)->toEqualWithDelta(9.0, 0.001);
});

it('keeps the stored expected kwh of a roof hour pv-engine gave no kwh for', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id, $other->id], $hours), $this->now);
    $raised = writerForecastHours(ghiDelta: 1.0);

    $sent = $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $raised], writerKwh([$showcase->id], $raised, 9.0), $this->now);

    expect($sent)->toBe(2 * 37)
        ->and(writerRow($showcase->id, '2026-12-04T11:00:00Z')->kwh_expected)->toEqualWithDelta(9.0, 0.001)
        ->and(writerRow($other->id, '2026-12-04T11:00:00Z')->ghi_f)->toEqualWithDelta(390, 0.001)
        ->and(writerRow($other->id, '2026-12-04T11:00:00Z')->kwh_expected)->toEqualWithDelta(0.389, 0.001);
});

it('always rewrites satellite hours', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $satellite = writerSatelliteHours('2026-12-03T10:00:00Z', '2026-12-04T10:00:00Z');
    $writer = app(HourlySeriesWriter::class);
    $writer->writeSatellite(writerRoofs(), ['42.4375_19.2875' => $satellite], writerKwh([$showcase->id], $satellite), $this->now);
    $raised = array_map(fn (RadiationHour $hour): RadiationHour => new RadiationHour($hour->ts, $hour->ghi + 1, $hour->dni, $hour->dhi), $satellite);

    $sent = $writer->writeSatellite(writerRoofs(), ['42.4375_19.2875' => $raised], writerKwh([$showcase->id], $raised, 9.0), $this->now);

    $row = writerRow($showcase->id, '2026-12-03T11:00:00Z');
    expect($sent)->toBe(23)
        ->and($row->ghi_s)->toEqualWithDelta(432.2, 0.001)
        ->and($row->kwh_measured)->toEqualWithDelta(9.0, 0.001)
        ->and($row->ghi_f)->toBeNull()
        ->and($row->kwh_expected)->toBeNull();
});

it('stores satellite radiation without touching measured kwh when pv-engine is down', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $satellite = writerSatelliteHours('2026-12-03T10:00:00Z', '2026-12-04T10:00:00Z');
    $writer = app(HourlySeriesWriter::class);
    $writer->writeSatellite(writerRoofs(), ['42.4375_19.2875' => $satellite], writerKwh([$showcase->id], $satellite), $this->now);
    $raised = array_map(fn (RadiationHour $hour): RadiationHour => new RadiationHour($hour->ts, $hour->ghi + 1, $hour->dni, $hour->dhi), $satellite);

    $sent = $writer->writeSatellite(writerRoofs(), ['42.4375_19.2875' => $raised], null, $this->now);

    $row = writerRow($showcase->id, '2026-12-03T11:00:00Z');
    expect($sent)->toBe(23)
        ->and($row->ghi_s)->toEqualWithDelta(432.2, 0.001)
        ->and($row->kwh_measured)->toEqualWithDelta(0.4312, 0.001);
});

it('upserts in chunks of 1000 rows', function () {
    SeriesFixtures::showcaseRoof();
    SeriesFixtures::roof();
    SeriesFixtures::roof();
    $roofs = writerRoofs();
    $hours = writerForecastHours();
    $upserts = 0;
    DB::listen(function ($query) use (&$upserts) {
        $upserts += str_starts_with($query->sql, 'insert into "hourly_series"') ? 1 : 0;
    });

    $sent = app(HourlySeriesWriter::class)->writeForecast(
        $roofs, ['42.4375_19.2875' => $hours], writerKwh($roofs->map(fn (TrackedRoof $roof): int => $roof->id)->all(), $hours), $this->now,
    );

    expect($sent)->toBe(3 * 384)
        ->and($upserts)->toBe(2)
        ->and(DB::table('hourly_series')->count())->toBe(3 * 384);
});

it('sends one row per roof hour', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();

    $sent = app(HourlySeriesWriter::class)->writeForecast(
        writerRoofs()->concat(writerRoofs()), ['42.4375_19.2875' => [...$hours, ...$hours]], writerKwh([$showcase->id], $hours), $this->now,
    );

    expect($sent)->toBe(384)
        ->and(DB::table('hourly_series')->count())->toBe(384);
});

it('reads stored weather at the right hour when the session is not in utc', function () {
    DB::statement("SET TIME ZONE 'Europe/Podgorica'");
    $showcase = SeriesFixtures::showcaseRoof();
    $hours = writerForecastHours();
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours], writerKwh([$showcase->id], $hours), $this->now);

    $weather = $writer->storedWeather(
        ['42.4375_19.2875' => [$showcase->id]],
        CarbonImmutable::parse('2026-12-03T10:00:00Z'),
        CarbonImmutable::parse('2026-12-04T10:00:00Z'),
    );

    expect($weather['42.4375_19.2875'])->toHaveCount(24)
        ->and(array_key_first($weather['42.4375_19.2875']))->toBe('2026-12-03T11:00:00Z')
        ->and(array_key_last($weather['42.4375_19.2875']))->toBe('2026-12-04T10:00:00Z')
        ->and($weather['42.4375_19.2875']['2026-12-03T11:00:00Z']['temp'])->toEqualWithDelta(10.3, 0.001)
        ->and($weather['42.4375_19.2875']['2026-12-04T10:00:00Z']['temp'])->toEqualWithDelta(7.3, 0.001);
});

it('returns the stored weather of each cell from its own roofs only', function () {
    $showcase = SeriesFixtures::showcaseRoof();
    $other = SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625']);
    $withoutWeather = SeriesFixtures::roof(['grid_cell' => '42.4875_19.2625']);
    $hours = writerForecastHours();
    $warmer = array_map(fn (WeatherHour $hour): WeatherHour => new WeatherHour($hour->ts, $hour->ghi, $hour->dni, $hour->dhi, $hour->tempC + 10, $hour->windMs), $hours);
    $satellite = writerSatelliteHours('2026-12-03T10:00:00Z', '2026-12-04T10:00:00Z');
    $writer = app(HourlySeriesWriter::class);
    $writer->writeForecast(writerRoofs(), ['42.4375_19.2875' => $hours, '42.4625_19.2625' => $warmer], null, $this->now);
    $writer->writeSatellite(writerRoofs(), ['42.4875_19.2625' => $satellite], null, $this->now);

    $weather = $writer->storedWeather(
        ['42.4375_19.2875' => [$showcase->id], '42.4625_19.2625' => [$other->id], '42.4875_19.2625' => [$withoutWeather->id], '42.5125_19.2625' => []],
        CarbonImmutable::parse('2026-12-03T10:00:00Z'),
        CarbonImmutable::parse('2026-12-04T10:00:00Z'),
    );

    expect(DB::table('hourly_series')->where('roof_id', $withoutWeather->id)->count())->toBe(23)
        ->and(array_keys($weather))->toBe(['42.4375_19.2875', '42.4625_19.2625', '42.4875_19.2625', '42.5125_19.2625'])
        ->and($weather['42.4375_19.2875']['2026-12-03T11:00:00Z']['temp'])->toEqualWithDelta(10.3, 0.001)
        ->and($weather['42.4625_19.2625']['2026-12-03T11:00:00Z']['temp'])->toEqualWithDelta(20.3, 0.001)
        ->and($weather['42.4875_19.2625'])->toBe([])
        ->and($weather['42.5125_19.2625'])->toBe([]);
});

it('touches every given roof and nothing for an empty list', function () {
    $a = SeriesFixtures::showcaseRoof();
    $b = SeriesFixtures::roof();
    $writer = app(HourlySeriesWriter::class);

    $writer->touch([], 'satellite_fetched_at', $this->now);

    expect($a->fresh()->satellite_fetched_at)->toBeNull()
        ->and($b->fresh()->satellite_fetched_at)->toBeNull();

    $writer->touch([$a->id, $b->id], 'satellite_fetched_at', $this->now);

    expect($a->fresh()->satellite_fetched_at->equalTo($this->now))->toBeTrue()
        ->and($b->fresh()->satellite_fetched_at->equalTo($this->now))->toBeTrue()
        ->and($a->fresh()->forecast_fetched_at)->toBeNull();
});
