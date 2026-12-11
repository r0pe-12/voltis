<?php

namespace App\Services\Series;

use App\Contracts\Data\RadiationHour;
use App\Contracts\Data\WeatherHour;
use App\Services\Sources\PvEngine\PvEngineWire;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Writes the hourly layers of the tracked roofs into `hourly_series`, each
 * layer only into its own columns: the forecast into `ghi_f, dni_f, dhi_f,
 * temp_c, wind_ms, kwh_expected`, the satellite into `ghi_s, dni_s, dhi_s,
 * kwh_measured`. Rows are upserted by (`roof_id`, `ts`) in chunks.
 *
 * A `ts` is written with an explicit UTC offset, so a database session that is
 * not in UTC stores the same instant. An hour key is
 * PvEngineWire::timestamp() of the hour (`Y-m-d\TH:i:s\Z`).
 *
 * A forecast hour that already passed and has its expected kWh is frozen and
 * never rewritten: the expected production of an hour is the last forecast
 * given before it (SPEC §6.5). Satellite hours are always rewritten. A roof
 * hour without kWh (pv-engine did not answer) keeps the kWh it has stored.
 *
 * @phpstan-type Row array<string, int|float|string|null>
 */
class HourlySeriesWriter
{
    /**
     * @var list<string>
     */
    private const array KEY_COLUMNS = ['roof_id', 'ts'];

    private const int CHUNK_SIZE = 1000;

    /**
     * @var list<string>
     */
    private const array FETCHED_AT_COLUMNS = ['forecast_fetched_at', 'satellite_fetched_at'];

    /**
     * The forecast of every roof (`ghi_f, dni_f, dhi_f, temp_c, wind_ms`, and
     * `kwh_expected` when there is kWh), except the hours ≤ $now whose
     * `kwh_expected` is already stored.
     *
     * @param  Collection<int, TrackedRoof>  $roofs
     * @param  array<string, list<WeatherHour>>  $hoursByCell  cell ⇒ its forecast hours
     * @param  array<int, array<string, float>>|null  $kwhByRoof  roof id ⇒ hour key ⇒ kWh; null when pv-engine did not answer
     * @return int the number of rows sent to the database
     */
    public function writeForecast(Collection $roofs, array $hoursByCell, ?array $kwhByRoof, CarbonImmutable $now): int
    {
        /** @var array<string, Row> $rows */
        $rows = [];
        $earliestPast = null;

        foreach ($roofs as $roof) {
            foreach ($hoursByCell[$roof->cell] ?? [] as $hour) {
                $key = PvEngineWire::timestamp($hour->ts);

                $rows[self::rowKey($roof->id, $key)] = [
                    'roof_id' => $roof->id,
                    'ts' => self::moment($hour->ts),
                    'ghi_f' => $hour->ghi,
                    'dni_f' => $hour->dni,
                    'dhi_f' => $hour->dhi,
                    'temp_c' => $hour->tempC,
                    'wind_ms' => $hour->windMs,
                    'kwh_expected' => $kwhByRoof[$roof->id][$key] ?? null,
                ];

                if ($hour->ts->lessThanOrEqualTo($now) && ($earliestPast === null || $hour->ts->lessThan($earliestPast))) {
                    $earliestPast = $hour->ts;
                }
            }
        }

        if ($earliestPast !== null) {
            $rows = array_diff_key($rows, $this->frozenHours($roofs, $earliestPast, $now));
        }

        return $this->upsert($rows, 'kwh_expected', $now);
    }

    /**
     * The satellite radiation of every roof (`ghi_s, dni_s, dhi_s`, and
     * `kwh_measured` when there is kWh); always rewritten.
     *
     * @param  Collection<int, TrackedRoof>  $roofs
     * @param  array<string, list<RadiationHour>>  $hoursByCell  cell ⇒ its satellite hours
     * @param  array<int, array<string, float>>|null  $kwhByRoof  roof id ⇒ hour key ⇒ kWh; null when pv-engine did not answer
     * @return int the number of rows sent to the database
     */
    public function writeSatellite(Collection $roofs, array $hoursByCell, ?array $kwhByRoof, CarbonImmutable $now): int
    {
        /** @var array<string, Row> $rows */
        $rows = [];

        foreach ($roofs as $roof) {
            foreach ($hoursByCell[$roof->cell] ?? [] as $hour) {
                $key = PvEngineWire::timestamp($hour->ts);

                $rows[self::rowKey($roof->id, $key)] = [
                    'roof_id' => $roof->id,
                    'ts' => self::moment($hour->ts),
                    'ghi_s' => $hour->ghi,
                    'dni_s' => $hour->dni,
                    'dhi_s' => $hour->dhi,
                    'kwh_measured' => $kwhByRoof[$roof->id][$key] ?? null,
                ];
            }
        }

        return $this->upsert($rows, 'kwh_measured', $now);
    }

    /**
     * The stored temperature and wind of each cell for `$from < ts ≤ $to`,
     * taken from any roof of the cell; only hours where neither is null.
     * Every cell asked for is a key, also when it has no stored hour.
     *
     * @param  array<string, list<int>>  $roofIdsByCell  cell ⇒ ids of its roofs
     * @return array<string, array<string, array{temp: float, wind: float}>> cell ⇒ hour key ⇒ weather, by time
     */
    public function storedWeather(array $roofIdsByCell, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $weather = array_fill_keys(array_keys($roofIdsByCell), []);
        $roofIds = array_values(array_unique(array_merge(...array_values($roofIdsByCell))));

        if ($roofIds === []) {
            return $weather;
        }

        $rows = DB::table('hourly_series')
            ->select(['roof_id', 'ts', 'temp_c', 'wind_ms'])
            ->whereIn('roof_id', $roofIds)
            ->where('ts', '>', self::moment($from))
            ->where('ts', '<=', self::moment($to))
            ->whereNotNull('temp_c')
            ->whereNotNull('wind_ms')
            ->orderBy('ts')
            ->orderBy('roof_id')
            ->get();

        /** @var array<int, array<string, array{temp: float, wind: float}>> $byRoof */
        $byRoof = [];

        foreach ($rows as $row) {
            $byRoof[(int) $row->roof_id][self::hourKey($row->ts)] = [
                'temp' => (float) $row->temp_c,
                'wind' => (float) $row->wind_ms,
            ];
        }

        foreach ($roofIdsByCell as $cell => $ids) {
            foreach ($ids as $id) {
                $weather[$cell] += $byRoof[$id] ?? [];
            }

            ksort($weather[$cell], SORT_STRING);
        }

        return $weather;
    }

    /**
     * Sets a fetch moment of the given roofs to $now.
     *
     * @param  list<int>  $roofIds
     * @param  string  $column  `forecast_fetched_at` or `satellite_fetched_at`
     *
     * @throws InvalidArgumentException for any other column
     */
    public function touch(array $roofIds, string $column, CarbonImmutable $now): void
    {
        if (! in_array($column, self::FETCHED_AT_COLUMNS, true)) {
            throw new InvalidArgumentException("Cannot touch roofs.{$column}: only forecast_fetched_at and satellite_fetched_at are fetch moments.");
        }

        if ($roofIds === []) {
            return;
        }

        DB::table('roofs')->whereIn('id', $roofIds)->update([$column => self::moment($now)]);
    }

    /**
     * The roof hours in $earliest ≤ ts ≤ $now whose `kwh_expected` is stored,
     * read in one query; the lower bound only keeps the query to the hours
     * being written.
     *
     * @param  Collection<int, TrackedRoof>  $roofs
     * @return array<string, true> row key ⇒ true
     */
    private function frozenHours(Collection $roofs, CarbonImmutable $earliest, CarbonImmutable $now): array
    {
        $rows = DB::table('hourly_series')
            ->select(['roof_id', 'ts'])
            ->whereIn('roof_id', $roofs->map(fn (TrackedRoof $roof): int => $roof->id)->unique()->values()->all())
            ->where('ts', '>=', self::moment($earliest))
            ->where('ts', '<=', self::moment($now))
            ->whereNotNull('kwh_expected')
            ->get();

        $frozen = [];

        foreach ($rows as $row) {
            $frozen[self::rowKey((int) $row->roof_id, self::hourKey($row->ts))] = true;
        }

        return $frozen;
    }

    /**
     * Upserts the rows with `updated_at = $now`. A row whose kWh is null is
     * sent without the kWh column, so the stored kWh stays; all rows of one
     * upsert call have the same columns.
     *
     * @param  array<string, Row>  $rows
     * @return int the number of rows sent
     */
    private function upsert(array $rows, string $kwhColumn, CarbonImmutable $now): int
    {
        $updatedAt = self::moment($now);
        $withKwh = [];
        $withoutKwh = [];

        foreach ($rows as $row) {
            $row['updated_at'] = $updatedAt;

            if ($row[$kwhColumn] === null) {
                unset($row[$kwhColumn]);
                $withoutKwh[] = $row;
            } else {
                $withKwh[] = $row;
            }
        }

        foreach ([$withKwh, $withoutKwh] as $group) {
            foreach (array_chunk($group, self::CHUNK_SIZE) as $chunk) {
                $update = array_values(array_diff(array_keys($chunk[0]), self::KEY_COLUMNS));

                DB::table('hourly_series')->upsert($chunk, self::KEY_COLUMNS, $update);
            }
        }

        return count($withKwh) + count($withoutKwh);
    }

    /**
     * A moment as the database stores it, with an explicit offset.
     */
    private static function moment(CarbonImmutable $ts): string
    {
        return $ts->utc()->format('Y-m-d H:i:sP');
    }

    /**
     * The hour key of a `ts` read from the database, in whatever time zone
     * the session returned it.
     */
    private static function hourKey(mixed $ts): string
    {
        return PvEngineWire::timestamp(CarbonImmutable::parse((string) $ts)->utc());
    }

    private static function rowKey(int $roofId, string $hourKey): string
    {
        return $roofId.' '.$hourKey;
    }
}
