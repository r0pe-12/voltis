<?php

namespace App\Services\Sources\OpenMeteo;

use App\Contracts\Data\RadiationHour;
use App\Contracts\Data\WeatherHour;
use App\Contracts\OpenMeteoClient;
use App\Exceptions\SourceUnavailable;
use App\Support\GridCell;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

/**
 * Open-Meteo over HTTP: one forecast call for all cells and one satellite call
 * per cell, both in UTC (`timezone=GMT`). A `ts` is the end of the hour, as
 * Open-Meteo radiation is the mean of the preceding hour. An hour with any
 * null value is skipped, never turned into zero (SPEC §0.3).
 */
class HttpOpenMeteoClient implements OpenMeteoClient
{
    public const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

    public const SATELLITE_URL = 'https://satellite-api.open-meteo.com/v1/archive';

    private const FORECAST_SOURCE = 'open-meteo-forecast';

    private const SATELLITE_SOURCE = 'open-meteo-satellite';

    /**
     * Requested forecast variables, by the WeatherHour field each one fills.
     */
    private const FORECAST_VARIABLES = [
        'ghi' => 'shortwave_radiation',
        'dni' => 'direct_normal_irradiance',
        'dhi' => 'diffuse_radiation',
        'tempC' => 'temperature_2m',
        'windMs' => 'wind_speed_10m',
    ];

    /**
     * Requested satellite variables, by the RadiationHour field each one fills.
     */
    private const SATELLITE_VARIABLES = [
        'ghi' => 'shortwave_radiation',
        'dni' => 'direct_normal_irradiance',
        'dhi' => 'diffuse_radiation',
    ];

    private const SATELLITE_MODEL = 'satellite_radiation_seamless';

    /**
     * The forecast of yesterday, today and tomorrow (`past_days=1`,
     * `forecast_days=2`).
     *
     * @param  list<string>  $cells
     * @return array<string, list<WeatherHour>>
     */
    public function forecast(array $cells): array
    {
        return $this->forecastOf($cells, ['past_days' => 1, 'forecast_days' => 2]);
    }

    /**
     * The forecast hours with `$from < ts ≤ $to`. Open-Meteo is asked for the
     * whole UTC days of both moments.
     *
     * @param  list<string>  $cells
     * @return array<string, list<WeatherHour>>
     */
    public function forecastBetween(array $cells, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $forecast = $this->forecastOf($cells, [
            'start_date' => $from->utc()->toDateString(),
            'end_date' => $to->utc()->toDateString(),
        ]);

        return array_map(
            fn (array $hours): array => array_values(array_filter(
                $hours,
                fn (WeatherHour $hour): bool => $hour->ts->greaterThan($from) && $hour->ts->lessThanOrEqualTo($to),
            )),
            $forecast,
        );
    }

    /**
     * One forecast call for all cells over the given range. Open-Meteo answers
     * several locations with a list in the order of the request and one
     * location with a bare object; the returned coordinates are model grid
     * points, so the cells are matched by position only.
     *
     * @param  list<string>  $cells
     * @param  array<string, string|int>  $range  `past_days`/`forecast_days` or `start_date`/`end_date`
     * @return array<string, list<WeatherHour>>
     */
    private function forecastOf(array $cells, array $range): array
    {
        $cells = array_values(array_unique($cells));

        if ($cells === []) {
            return [];
        }

        $centres = array_map(GridCell::center(...), $cells);

        $body = $this->get(self::FORECAST_SOURCE, self::FORECAST_URL, [
            'latitude' => implode(',', array_map(fn (array $centre): string => $this->coordinate($centre['lat']), $centres)),
            'longitude' => implode(',', array_map(fn (array $centre): string => $this->coordinate($centre['lng']), $centres)),
            'hourly' => implode(',', self::FORECAST_VARIABLES),
            ...$range,
            'timezone' => 'GMT',
            'wind_speed_unit' => 'ms',
        ])->json();

        $locations = is_array($body) && ! array_is_list($body) ? [$body] : $body;

        if (! is_array($locations) || count($locations) !== count($cells)) {
            $count = count($cells);
            $got = is_array($locations) ? count($locations) : get_debug_type($locations);

            throw new SourceUnavailable(self::FORECAST_SOURCE, "expected {$count} ".Str::plural('location', $count).", got {$got}");
        }

        $forecast = [];

        foreach ($cells as $i => $cell) {
            $forecast[$cell] = array_map(
                fn (array $hour): WeatherHour => new WeatherHour(
                    $hour['ts'],
                    $hour['values']['ghi'],
                    $hour['values']['dni'],
                    $hour['values']['dhi'],
                    $hour['values']['tempC'],
                    $hour['values']['windMs'],
                ),
                $this->hours(self::FORECAST_SOURCE, $cell, $locations[$i], self::FORECAST_VARIABLES),
            );
        }

        return $forecast;
    }

    /**
     * The satellite hours with `$from < ts ≤ $to`. Open-Meteo is asked for the
     * whole UTC days of both moments; hours it has not processed yet are null
     * and skipped.
     *
     * @return list<RadiationHour>
     */
    public function satellite(string $cell, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $centre = GridCell::center($cell);

        $body = $this->get(self::SATELLITE_SOURCE, self::SATELLITE_URL, [
            'latitude' => $this->coordinate($centre['lat']),
            'longitude' => $this->coordinate($centre['lng']),
            'models' => self::SATELLITE_MODEL,
            'hourly' => implode(',', self::SATELLITE_VARIABLES),
            'start_date' => $from->utc()->toDateString(),
            'end_date' => $to->utc()->toDateString(),
            'timezone' => 'GMT',
        ])->json();

        $hours = [];

        foreach ($this->hours(self::SATELLITE_SOURCE, $cell, $body, self::SATELLITE_VARIABLES) as $hour) {
            if ($hour['ts']->greaterThan($from) && $hour['ts']->lessThanOrEqualTo($to)) {
                $hours[] = new RadiationHour($hour['ts'], $hour['values']['ghi'], $hour['values']['dni'], $hour['values']['dhi']);
            }
        }

        return $hours;
    }

    /**
     * GET with 2 retries 500 ms apart, only after a connection error or a
     * 5xx; any answer other than 2xx then makes the source unavailable.
     *
     * @param  array<string, string|int>  $query
     */
    private function get(string $source, string $url, array $query): Response
    {
        try {
            $response = Http::acceptJson()
                ->timeout(20)
                ->connectTimeout(5)
                ->retry(3, 500, when: fn (?Throwable $e): bool => $e instanceof ConnectionException
                    || ($e instanceof RequestException && $e->response->serverError()), throw: false)
                ->get($url, $query);
        } catch (ConnectionException $e) {
            throw new SourceUnavailable($source, 'connection failed: '.$e->getMessage());
        } catch (RequestException $e) {
            $response = $e->response;
        }

        if (! $response->successful()) {
            throw new SourceUnavailable($source, "HTTP {$response->status()}: ".Str::limit($response->body(), 200));
        }

        return $response;
    }

    /**
     * The hours of one location, read column by column. An hour with any null
     * value is skipped; a location that is not in UTC, lacks a requested
     * variable or has columns of different lengths is unusable.
     *
     * @template TField of string
     *
     * @param  array<TField, string>  $variables  field ⇒ Open-Meteo variable
     * @return list<array{ts: CarbonImmutable, values: array<TField, float>}>
     */
    private function hours(string $source, string $cell, mixed $location, array $variables): array
    {
        $fail = fn (string $reason): SourceUnavailable => new SourceUnavailable($source, "cell {$cell}: {$reason}");

        if (! is_array($location)) {
            throw $fail('the location is not an object');
        }

        $offset = $location['utc_offset_seconds'] ?? null;

        if ($offset !== 0) {
            throw $fail('utc_offset_seconds is '.json_encode($offset).', expected 0');
        }

        $hourly = $location['hourly'] ?? null;
        $times = is_array($hourly) ? ($hourly['time'] ?? null) : null;

        if (! is_array($times) || ! array_is_list($times)) {
            throw $fail('hourly.time is missing');
        }

        /** @var array<string, list<mixed>> $columns */
        $columns = [];

        foreach ($variables as $variable) {
            $column = $hourly[$variable] ?? null;

            if (! is_array($column) || ! array_is_list($column) || count($column) !== count($times)) {
                throw $fail("hourly.{$variable} is missing or does not match hourly.time");
            }

            $columns[$variable] = $column;
        }

        $hours = [];

        foreach ($times as $i => $time) {
            $ts = $this->timestamp($time) ?? throw $fail('hourly.time has an invalid time '.json_encode($time));
            $values = [];

            foreach ($variables as $field => $variable) {
                $value = $columns[$variable][$i];

                if ($value === null) {
                    continue 2;
                }

                if (! is_int($value) && ! is_float($value)) {
                    throw $fail("hourly.{$variable} has a non-numeric value ".json_encode($value));
                }

                $values[$field] = (float) $value;
            }

            $hours[] = ['ts' => $ts, 'values' => $values];
        }

        return $hours;
    }

    /**
     * An Open-Meteo `Y-m-d\TH:i` time in UTC, or null when it is not one
     * (including dates PHP would roll over, such as month 13).
     */
    private function timestamp(mixed $time): ?CarbonImmutable
    {
        if (! is_string($time)) {
            return null;
        }

        try {
            $ts = CarbonImmutable::createFromFormat('Y-m-d\TH:i', $time, 'UTC');
        } catch (InvalidArgumentException) {
            return null;
        }

        return $ts instanceof CarbonImmutable && $ts->format('Y-m-d\TH:i') === $time ? $ts : null;
    }

    private function coordinate(float $degrees): string
    {
        return sprintf('%.4F', $degrees);
    }
}
