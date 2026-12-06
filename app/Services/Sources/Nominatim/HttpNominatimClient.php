<?php

namespace App\Services\Sources\Nominatim;

use App\Contracts\Data\GeocodeCandidate;
use App\Contracts\NominatimClient;
use App\Exceptions\SourceUnavailable;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Asks Nominatim (OpenStreetMap) for places matching an address, as the
 * usage policy allows: from the server only, with an identifying
 * User-Agent, at most 1 request/s across all processes and with every
 * answer cached.
 *
 * A failed attempt (broken connection, a status other than 200, a body that
 * is not a JSON list) is logged as nominatim_unavailable and tried again up
 * to MAX_ATTEMPTS in all, each attempt waiting for the same rate lock; then
 * SourceUnavailable carries the reason of the last one. Answers, including
 * empty ones, are cached for 7 days per normalized query; failures never
 * are. The query itself is never logged: it may be someone's home address.
 */
final class HttpNominatimClient implements NominatimClient
{
    public const string BASE_URL = 'https://nominatim.openstreetmap.org';

    public const int CACHE_TTL_DAYS = 7;

    /**
     * Taken for 1 s before every request and never released, so it expires
     * on its own and all processes together send at most 1 request/s.
     */
    public const string RATE_LOCK = 'nominatim:rate-limit';

    public const int LOCK_WAIT_SECONDS = 5;

    public const int TIMEOUT_SECONDS = 5;

    public const int CONNECT_TIMEOUT_SECONDS = 3;

    public const int MAX_ATTEMPTS = 3;

    public const int RESULT_LIMIT = 5;

    private const string SOURCE = 'nominatim';

    /**
     * @return list<GeocodeCandidate>
     *
     * @throws SourceUnavailable when every attempt failed or the rate lock stayed busy
     */
    public function search(string $query): array
    {
        $query = self::collapseWhitespace($query);
        $key = self::cacheKey($query);
        $cached = Cache::get($key);

        if (is_array($cached)) {
            return $this->candidates($cached);
        }

        $items = $this->fetch($query);

        Cache::put($key, $items, now()->addDays(self::CACHE_TTL_DAYS));

        return $this->candidates($items);
    }

    /**
     * The cache key of an answer: the query trimmed, its whitespace runs
     * collapsed to one space and lowercased.
     */
    public static function cacheKey(string $query): string
    {
        return 'nominatim:search:'.sha1(mb_strtolower(self::collapseWhitespace($query)));
    }

    private static function collapseWhitespace(string $query): string
    {
        return (string) preg_replace('/\s+/u', ' ', trim($query));
    }

    /**
     * @return list<mixed> the decoded jsonv2 list
     *
     * @throws SourceUnavailable
     */
    private function fetch(string $query): array
    {
        for ($attempt = 1; ; $attempt++) {
            $this->waitForRateLock($attempt);

            try {
                return $this->request($query, $attempt);
            } catch (SourceUnavailable $failure) {
                if ($attempt >= self::MAX_ATTEMPTS) {
                    throw $failure;
                }
            }
        }
    }

    /**
     * @throws SourceUnavailable when the lock stays busy, without a further attempt
     */
    private function waitForRateLock(int $attempt): void
    {
        try {
            Cache::lock(self::RATE_LOCK, 1)->block(self::LOCK_WAIT_SECONDS);
        } catch (LockTimeoutException) {
            throw $this->unavailable('rate_lock_timeout', null, $attempt);
        }
    }

    /**
     * @return list<mixed>
     *
     * @throws SourceUnavailable when this attempt failed
     */
    private function request(string $query, int $attempt): array
    {
        try {
            $response = $this->send($query);
        } catch (ConnectionException) {
            throw $this->unavailable('connection', null, $attempt);
        } catch (RequestException $exception) {
            // A 4xx/5xx whose body then failed to arrive (timeout, reset).
            throw $this->unavailable('http_status', $exception->response->status(), $attempt);
        }

        if ($response->status() !== 200) {
            throw $this->unavailable('http_status', $response->status(), $attempt);
        }

        $body = $response->json();

        if (! is_array($body) || ! array_is_list($body)) {
            throw $this->unavailable('invalid_body', $response->status(), $attempt);
        }

        return $body;
    }

    /**
     * @throws ConnectionException
     * @throws RequestException
     */
    private function send(string $query): Response
    {
        return Http::withHeaders(['User-Agent' => (string) config('voltis.nominatim_user_agent')])
            ->acceptJson()
            ->timeout(self::TIMEOUT_SECONDS)
            ->connectTimeout(self::CONNECT_TIMEOUT_SECONDS)
            ->get(self::BASE_URL.'/search', [
                'q' => $query,
                'format' => 'jsonv2',
                'countrycodes' => 'me',
                'limit' => self::RESULT_LIMIT,
                'accept-language' => 'sr-Latn',
            ]);
    }

    /**
     * Items with a numeric lat and lon and a non-empty display_name, at most
     * RESULT_LIMIT of them; anything else is skipped.
     *
     * @param  array<mixed>  $items
     * @return list<GeocodeCandidate>
     */
    private function candidates(array $items): array
    {
        $candidates = [];

        foreach ($items as $item) {
            if (count($candidates) === self::RESULT_LIMIT) {
                break;
            }

            if (! is_array($item)
                || ! is_numeric($item['lat'] ?? null)
                || ! is_numeric($item['lon'] ?? null)
                || ! is_string($item['display_name'] ?? null)
                || trim($item['display_name']) === '') {
                continue;
            }

            $candidates[] = new GeocodeCandidate(trim($item['display_name']), (float) $item['lat'], (float) $item['lon'], self::SOURCE);
        }

        return $candidates;
    }

    /**
     * Logs a failed attempt, without the query, and gives the exception that
     * reports it.
     *
     * @param  'http_status'|'connection'|'invalid_body'|'rate_lock_timeout'  $reason
     */
    private function unavailable(string $reason, ?int $status, int $attempt): SourceUnavailable
    {
        Log::warning('nominatim_unavailable', [
            'reason' => $reason,
            'status' => $status,
            'attempt' => $attempt,
        ]);

        return new SourceUnavailable(self::SOURCE, $reason);
    }
}
