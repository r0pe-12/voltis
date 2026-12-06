<?php

namespace App\Services\Sources\Pvgis;

use App\Contracts\Data\OptimalAngles;
use App\Contracts\Data\PvcalcRequest;
use App\Contracts\Data\PvcalcResult;
use App\Contracts\PvgisClient;
use App\Exceptions\MissingParameter;
use App\Exceptions\NotImplemented;
use App\Exceptions\SourceUnavailable;
use App\Support\Horizon;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use JsonException;
use Throwable;

/**
 * Asks PVGIS 5.3 (JRC) from the server for the yield of a roof (PVcalc), the
 * terrain horizon of a point (printhorizon) and its optimal angles.
 *
 * Every request waits at most 15 s (5 s to connect) and is retried twice,
 * 500 ms apart, after a lost connection, a 5xx or a 429. Any other failure,
 * and any answer that does not have every number the client reads (finite,
 * yields not negative, a yearly yield of at least 0.1 kWh per kWp after
 * rounding, exactly 12 months), is a SourceUnavailable: PVGIS never turns
 * into zeros. Recognised answers are cached for 30 days as
 * arrays, keyed by the point (6 decimals), the angles (1 decimal), the peak
 * power, the loss and the horizon hash; failures never are. The angles are
 * sent to PVGIS with the same decimal as the cache key, so a cached answer is
 * always the answer to its key.
 *
 * @phpstan-type PvcalcAnswer array{kwh_year: float, kwh_month: list<float>, specific_yield: float, fetched_at: string, source_version: string}
 * @phpstan-type OptimalAnswer array{tilt_deg: float, aspect_deg: float, specific_yield: float}
 */
class HttpPvgisClient implements PvgisClient
{
    public const string BASE_URL = 'https://re.jrc.ec.europa.eu/api/v5_3/';

    public const int CACHE_TTL_DAYS = 30;

    /**
     * The first try and two retries.
     */
    public const int TRIES = 3;

    public const int RETRY_SLEEP_MILLISECONDS = 500;

    public const int TIMEOUT_SECONDS = 15;

    public const int CONNECT_TIMEOUT_SECONDS = 5;

    private const string SOURCE = 'pvgis';

    private const string VERSION = 'PVGIS 5.3';

    /**
     * The most characters of a body or a message a SourceUnavailable keeps.
     */
    private const int REASON_MAX_CHARS = 200;

    private const int MONTHS = 12;

    private const int HORIZON_DIRECTIONS = 36;

    /**
     * The optimal angles are asked for 1 kWp, so their yearly yield is the
     * specific yield.
     */
    private const int OPTIMAL_PEAK_POWER_KWP = 1;

    public function __construct(private Parameters $parameters) {}

    /**
     * @throws SourceUnavailable when PVGIS does not answer usably
     * @throws InvalidArgumentException when the request has a number that is not finite, a peak power that is not positive or a horizon without 36 finite values
     */
    public function pvcalc(PvcalcRequest $r): PvcalcResult
    {
        $this->guardRequest($r);

        $tiltDeg = self::oneDecimal($r->tiltDeg);
        $aspectDeg = self::oneDecimal($r->aspectDeg);

        $key = 'pvgis:pvcalc:'.sha1(json_encode([
            self::coordinate($r->lat),
            self::coordinate($r->lng),
            $tiltDeg,
            $aspectDeg,
            $r->kwp,
            $r->lossPct,
            $r->horizon36 === null ? null : Horizon::hash($r->horizon36),
        ], JSON_THROW_ON_ERROR));

        /** @var PvcalcAnswer $answer */
        $answer = Cache::remember($key, now()->addDays(self::CACHE_TTL_DAYS), function () use ($r, $tiltDeg, $aspectDeg): array {
            $query = [
                'lat' => self::coordinate($r->lat),
                'lon' => self::coordinate($r->lng),
                'peakpower' => self::decimal($r->kwp),
                'loss' => self::decimal($r->lossPct),
                'angle' => self::decimal($tiltDeg),
                'aspect' => self::decimal($aspectDeg),
                'outputformat' => 'json',
            ];

            if ($r->horizon36 !== null) {
                $query['usehorizon'] = '1';
                $query['userhorizon'] = implode(',', array_map(
                    fn (float $angle): string => number_format($angle, 1, '.', ''),
                    $r->horizon36,
                ));
            }

            return self::readPvcalc($this->fetch('PVcalc', $query), $r->kwp);
        });

        return new PvcalcResult(
            kwhYear: $answer['kwh_year'],
            kwhMonth: $answer['kwh_month'],
            specificYield: $answer['specific_yield'],
            fetchedAt: CarbonImmutable::parse($answer['fetched_at'])->utc(),
            sourceVersion: $answer['source_version'],
        );
    }

    /**
     * @throws SourceUnavailable when PVGIS does not answer usably
     * @throws InvalidArgumentException when the point is not finite
     */
    public function horizon(float $lat, float $lng): array
    {
        self::guardFinite(['lat' => $lat, 'lng' => $lng]);

        $key = 'pvgis:horizon:'.self::coordinate($lat).':'.self::coordinate($lng);

        /** @var list<float> $horizon */
        $horizon = Cache::remember($key, now()->addDays(self::CACHE_TTL_DAYS), fn (): array => self::readHorizon($this->fetch('printhorizon', [
            'lat' => self::coordinate($lat),
            'lon' => self::coordinate($lng),
            'outputformat' => 'json',
        ])));

        return $horizon;
    }

    /**
     * @throws SourceUnavailable when PVGIS does not answer usably
     * @throws MissingParameter when system_loss has no value
     * @throws InvalidArgumentException when the point is not finite
     */
    public function optimalAngles(float $lat, float $lng): OptimalAngles
    {
        self::guardFinite(['lat' => $lat, 'lng' => $lng]);

        $lossPct = self::decimal($this->systemLossPct());
        $key = 'pvgis:optimal:'.self::coordinate($lat).':'.self::coordinate($lng).':'.$lossPct;

        /** @var OptimalAnswer $answer */
        $answer = Cache::remember($key, now()->addDays(self::CACHE_TTL_DAYS), fn (): array => self::readOptimalAngles($this->fetch('PVcalc', [
            'lat' => self::coordinate($lat),
            'lon' => self::coordinate($lng),
            'peakpower' => (string) self::OPTIMAL_PEAK_POWER_KWP,
            'loss' => $lossPct,
            'optimalangles' => '1',
            'outputformat' => 'json',
        ])));

        return new OptimalAngles($answer['tilt_deg'], $answer['aspect_deg'], $answer['specific_yield']);
    }

    public function tmy(float $lat, float $lng): array
    {
        throw new NotImplemented(__METHOD__);
    }

    /**
     * GET an endpoint, with the timeouts and retries of the class.
     *
     * An ordinary non-2xx answer comes back as a response (the retries do not
     * throw). A RequestException arrives only from a transfer error that still
     * carries a 4xx/5xx answer, e.g. the connection broke while the body of an
     * error answer was arriving; it is a rejection like any other non-2xx.
     *
     * @param  array<string, string>  $query
     *
     * @throws SourceUnavailable
     */
    private function fetch(string $endpoint, array $query): Response
    {
        try {
            $response = Http::baseUrl(self::BASE_URL)
                ->acceptJson()
                ->timeout(self::TIMEOUT_SECONDS)
                ->connectTimeout(self::CONNECT_TIMEOUT_SECONDS)
                ->retry(
                    self::TRIES,
                    self::RETRY_SLEEP_MILLISECONDS,
                    fn (?Throwable $exception): bool => self::isTransient($exception),
                    throw: false,
                )
                ->get($endpoint, $query);
        } catch (ConnectionException $e) {
            throw new SourceUnavailable(self::SOURCE, 'connection: '.self::excerpt($e->getMessage()));
        } catch (RequestException $e) {
            throw self::rejected($e->response);
        }

        if (! $response->successful()) {
            throw self::rejected($response);
        }

        return $response;
    }

    /**
     * A lost connection, a server error and a rate limit are worth another try.
     */
    private static function isTransient(?Throwable $exception): bool
    {
        if ($exception instanceof ConnectionException) {
            return true;
        }

        return $exception instanceof RequestException
            && ($exception->response->serverError() || $exception->response->status() === 429);
    }

    /**
     * @return PvcalcAnswer
     *
     * @throws SourceUnavailable
     */
    private static function readPvcalc(Response $response, float $kwp): array
    {
        $answer = self::decode($response);
        $kwhYear = self::energy($response, $answer, 'outputs.totals.fixed.E_y');
        $specificYield = self::specificYield($response, $kwhYear, $kwp);
        $months = Arr::get($answer, 'outputs.monthly.fixed');

        if (! is_array($months) || ! array_is_list($months) || count($months) !== self::MONTHS) {
            throw self::unrecognised($response, 'outputs.monthly.fixed does not have '.self::MONTHS.' months');
        }

        $kwhMonth = [];

        foreach ($months as $index => $month) {
            $monthNumber = $index + 1;

            if (! is_array($month) || ! is_numeric($month['month'] ?? null) || (float) $month['month'] !== (float) $monthNumber) {
                throw self::unrecognised($response, "outputs.monthly.fixed.{$index} is not month {$monthNumber}");
            }

            $kwhMonth[] = self::energy($response, $month, 'E_m', "outputs.monthly.fixed.{$index}.E_m");
        }

        $radiationDb = Arr::get($answer, 'inputs.meteo_data.radiation_db');

        if (! is_string($radiationDb) || $radiationDb === '') {
            throw self::unrecognised($response, 'inputs.meteo_data.radiation_db is missing');
        }

        return [
            'kwh_year' => $kwhYear,
            'kwh_month' => $kwhMonth,
            'specific_yield' => $specificYield,
            'fetched_at' => CarbonImmutable::now('UTC')->toIso8601String(),
            'source_version' => sprintf(
                '%s %s %d–%d',
                self::VERSION,
                $radiationDb,
                (int) self::number($response, $answer, 'inputs.meteo_data.year_min'),
                (int) self::number($response, $answer, 'inputs.meteo_data.year_max'),
            ),
        ];
    }

    /**
     * @return list<float>
     *
     * @throws SourceUnavailable
     */
    private static function readHorizon(Response $response): array
    {
        $profile = Arr::get(self::decode($response), 'outputs.horizon_profile');

        if (! is_array($profile)) {
            throw self::unrecognised($response, 'outputs.horizon_profile is missing');
        }

        try {
            $horizon = Horizon::fromPvgisProfile($profile);
        } catch (InvalidArgumentException $e) {
            throw self::unrecognised($response, $e->getMessage());
        }

        if (count($horizon) !== self::HORIZON_DIRECTIONS || array_filter($horizon, fn (float $angle): bool => ! is_finite($angle)) !== []) {
            throw self::unrecognised($response, 'outputs.horizon_profile gives a height that is not finite');
        }

        return $horizon;
    }

    /**
     * @return OptimalAnswer
     *
     * @throws SourceUnavailable
     */
    private static function readOptimalAngles(Response $response): array
    {
        $answer = self::decode($response);

        return [
            'tilt_deg' => self::within($response, $answer, 'inputs.mounting_system.fixed.slope.value', 0.0, 90.0),
            'aspect_deg' => self::within($response, $answer, 'inputs.mounting_system.fixed.azimuth.value', -180.0, 180.0),
            'specific_yield' => self::specificYield(
                $response,
                self::energy($response, $answer, 'outputs.totals.fixed.E_y'),
                self::OPTIMAL_PEAK_POWER_KWP,
            ),
        ];
    }

    /**
     * @return array<array-key, mixed>
     *
     * @throws SourceUnavailable
     */
    private static function decode(Response $response): array
    {
        try {
            $answer = json_decode($response->body(), associative: true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw self::unrecognised($response, 'the body is not JSON: '.self::excerpt($response->body()));
        }

        if (! is_array($answer)) {
            throw self::unrecognised($response, 'the body is not a JSON object');
        }

        return $answer;
    }

    /**
     * A finite number at the path.
     *
     * @param  array<array-key, mixed>  $data
     *
     * @throws SourceUnavailable
     */
    private static function number(Response $response, array $data, string $path, ?string $label = null): float
    {
        $value = Arr::get($data, $path);

        if (! is_numeric($value) || ! is_finite((float) $value)) {
            throw self::unrecognised($response, ($label ?? $path).' is not a finite number');
        }

        return (float) $value;
    }

    /**
     * A yield at the path: a finite number that is not negative.
     *
     * @param  array<array-key, mixed>  $data
     *
     * @throws SourceUnavailable
     */
    private static function energy(Response $response, array $data, string $path, ?string $label = null): float
    {
        $energy = self::number($response, $data, $path, $label);

        if ($energy < 0) {
            throw self::unrecognised($response, ($label ?? $path).' is negative');
        }

        return $energy;
    }

    /**
     * The yearly yield per kWp, to 1 decimal. It must be positive: the rules
     * cannot size a system from a roof that yields nothing, so a yield that
     * rounds to 0 is not a usable answer.
     *
     * @throws SourceUnavailable
     */
    private static function specificYield(Response $response, float $kwhYear, float $kwp): float
    {
        $specificYield = round($kwhYear / $kwp, 1);

        if ($specificYield <= 0) {
            throw self::unrecognised($response, "outputs.totals.fixed.E_y gives no yield per kWp ({$kwhYear} kWh for {$kwp} kWp)");
        }

        return $specificYield;
    }

    /**
     * An angle at the path, between the limits.
     *
     * @param  array<array-key, mixed>  $data
     *
     * @throws SourceUnavailable
     */
    private static function within(Response $response, array $data, string $path, float $min, float $max): float
    {
        $angle = self::number($response, $data, $path);

        if ($angle < $min || $angle > $max) {
            throw self::unrecognised($response, "{$path} is outside {$min}…{$max}");
        }

        return $angle;
    }

    private function systemLossPct(): float
    {
        $systemLoss = $this->parameters->value('system_loss');

        if ($systemLoss === null) {
            throw new MissingParameter('system_loss');
        }

        return $systemLoss * 100;
    }

    /**
     * @throws InvalidArgumentException
     */
    private function guardRequest(PvcalcRequest $r): void
    {
        self::guardFinite([
            'lat' => $r->lat,
            'lng' => $r->lng,
            'tiltDeg' => $r->tiltDeg,
            'aspectDeg' => $r->aspectDeg,
            'kwp' => $r->kwp,
            'lossPct' => $r->lossPct,
        ]);

        if ($r->kwp <= 0) {
            throw new InvalidArgumentException("PVcalc needs a positive peak power, {$r->kwp} given.");
        }

        if ($r->horizon36 === null) {
            return;
        }

        if (count($r->horizon36) !== self::HORIZON_DIRECTIONS) {
            throw new InvalidArgumentException('PVcalc needs a horizon of '.self::HORIZON_DIRECTIONS.' values, '.count($r->horizon36).' given.');
        }

        self::guardFinite(array_combine(
            array_map(fn (int $index): string => "horizon36.{$index}", array_keys($r->horizon36)),
            $r->horizon36,
        ));
    }

    /**
     * @param  array<string, float>  $values
     *
     * @throws InvalidArgumentException
     */
    private static function guardFinite(array $values): void
    {
        foreach ($values as $name => $value) {
            if (! is_finite($value)) {
                throw new InvalidArgumentException("PVGIS needs a finite {$name}, {$value} given.");
            }
        }
    }

    private static function rejected(Response $response): SourceUnavailable
    {
        return new SourceUnavailable(self::SOURCE, $response->status().': '.self::excerpt($response->body()));
    }

    private static function unrecognised(Response $response, string $detail): SourceUnavailable
    {
        return new SourceUnavailable(self::SOURCE, $response->status().': unrecognised answer, '.self::excerpt($detail));
    }

    private static function excerpt(string $text): string
    {
        return mb_substr(trim($text), 0, self::REASON_MAX_CHARS);
    }

    /**
     * A coordinate as PVGIS queries and cache keys take it.
     */
    private static function coordinate(float $degrees): string
    {
        return sprintf('%.6f', $degrees);
    }

    private static function oneDecimal(float $value): float
    {
        return round($value, 1) + 0.0;
    }

    /**
     * A number for a query: at most 6 decimals, no trailing zeros, no float
     * noise (0.14 × 100 is "14", not "14.000000000000002").
     */
    private static function decimal(float $value): string
    {
        return (string) (round($value, 6) + 0.0);
    }
}
