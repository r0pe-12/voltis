<?php

namespace App\Services\Sources\PvEngine;

use App\Contracts\Data\SimulateRequest;
use App\Contracts\Data\ValidateRequest;
use App\Contracts\Data\ValidateResult;
use App\Contracts\PvEngineClient;
use App\Exceptions\SourceUnavailable;
use Carbon\CarbonImmutable;
use Carbon\Exceptions\InvalidFormatException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use stdClass;
use Throwable;

/**
 * pv-engine over HTTP at config('voltis.pv_engine_url') (design spec §6.4).
 * Bodies are in the wire format of PvEngineWire; a `ts` that comes back must
 * carry its UTC offset and is returned in UTC.
 */
class HttpPvEngineClient implements PvEngineClient
{
    private const SOURCE = 'pv-engine';

    private const SIMULATE_TIMEOUT = 60;

    private const VALIDATE_TIMEOUT = 120;

    /**
     * An ISO 8601 date and time with seconds and an explicit UTC offset.
     */
    private const TIMESTAMP_PATTERN = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/';

    /**
     * @return array<string, list<array{ts: CarbonImmutable, kwh: float}>> roof id ⇒ its hours
     */
    public function simulate(SimulateRequest $r): array
    {
        $response = $this->post('/simulate', [
            'model' => $r->model,
            'roofs' => $r->roofs,
            // pv-engine reads a map of cells; an empty PHP array would be sent as [].
            'series' => $r->series === [] ? new stdClass : $r->series,
        ], self::SIMULATE_TIMEOUT);

        $results = $response->json('results');

        if (! is_array($results) || ! array_is_list($results)) {
            throw $this->unusable($response, 'the body has no results list');
        }

        $energy = [];

        foreach ($results as $i => $result) {
            $roofId = is_array($result) ? ($result['roof_id'] ?? null) : null;
            $hours = is_array($result) ? ($result['hours'] ?? null) : null;

            if (! is_string($roofId)) {
                throw $this->unusable($response, "results[{$i}].roof_id is missing");
            }

            if (! is_array($hours) || ! array_is_list($hours)) {
                throw $this->unusable($response, "results[{$i}].hours is missing");
            }

            $energy[$roofId] = array_map(fn (mixed $hour): array => $this->hour($response, $i, $hour), $hours);
        }

        return $energy;
    }

    public function validate(ValidateRequest $r): ValidateResult
    {
        $response = $this->post('/validate', [
            'model' => $r->model,
            'roof' => $r->roof,
            'tmy' => PvEngineWire::weatherHours($r->tmy),
            'pvgis_kwh_year' => $r->pvgisKwhYear,
        ], self::VALIDATE_TIMEOUT);

        $number = function (string $key) use ($response): float {
            $value = $response->json($key);

            if (! is_int($value) && ! is_float($value)) {
                throw $this->unusable($response, "{$key} is missing or not a number");
            }

            return (float) $value;
        };

        return new ValidateResult($number('engine_kwh_year'), $number('pvgis_kwh_year'), $number('diff_pct'));
    }

    /**
     * POST with 2 retries 500 ms apart, only after a connection error or a
     * 5xx; any answer other than 2xx then makes pv-engine unavailable.
     *
     * @param  array<string, mixed>  $body
     */
    private function post(string $path, array $body, int $timeout): Response
    {
        try {
            $response = Http::baseUrl(config()->string('voltis.pv_engine_url'))
                ->acceptJson()
                ->timeout($timeout)
                ->retry(3, 500, when: fn (?Throwable $e): bool => $e instanceof ConnectionException
                    || ($e instanceof RequestException && $e->response->serverError()), throw: false)
                ->post($path, $body);
        } catch (ConnectionException $e) {
            throw new SourceUnavailable(self::SOURCE, 'connection failed: '.$e->getMessage());
        } catch (RequestException $e) {
            $response = $e->response;
        }

        if (! $response->successful()) {
            throw $this->unusable($response);
        }

        return $response;
    }

    /**
     * One hour of a simulate result.
     *
     * @return array{ts: CarbonImmutable, kwh: float}
     */
    private function hour(Response $response, int $result, mixed $hour): array
    {
        $ts = is_array($hour) ? $this->timestamp($hour['ts'] ?? null) : null;
        $kwh = is_array($hour) ? ($hour['kwh'] ?? null) : null;

        if ($ts === null) {
            throw $this->unusable($response, "results[{$result}].hours has an invalid ts");
        }

        if (! is_int($kwh) && ! is_float($kwh)) {
            throw $this->unusable($response, "results[{$result}].hours has a kwh that is not a number");
        }

        return ['ts' => $ts, 'kwh' => (float) $kwh];
    }

    /**
     * A pv-engine `ts` in UTC, or null when it is not an ISO 8601 date and
     * time with an explicit offset (a time without one would be read in the
     * application time zone), or when PHP would roll it over into another
     * date or time (such as hour 24 or February 30).
     */
    private function timestamp(mixed $ts): ?CarbonImmutable
    {
        if (! is_string($ts) || preg_match(self::TIMESTAMP_PATTERN, $ts) !== 1) {
            return null;
        }

        try {
            $parsed = CarbonImmutable::parse($ts);
        } catch (InvalidFormatException) {
            return null;
        }

        return $parsed->format('Y-m-d\TH:i:s') === substr($ts, 0, 19) ? $parsed->utc() : null;
    }

    /**
     * pv-engine is unavailable: the reason, the HTTP status and at most 200
     * characters of the answer body.
     */
    private function unusable(Response $response, ?string $reason = null): SourceUnavailable
    {
        $prefix = $reason === null ? '' : "{$reason}; ";

        return new SourceUnavailable(self::SOURCE, $prefix."HTTP {$response->status()}: ".Str::limit($response->body(), 200));
    }
}
