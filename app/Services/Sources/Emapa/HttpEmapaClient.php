<?php

namespace App\Services\Sources\Emapa;

use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use App\Contracts\EmapaClient;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Asks eMapa for the building or parcel under a clicked point
 * (GET /api/parcele/at), one request per second across all processes.
 *
 * Cloudflare now refuses a bare Chrome User-Agent with HTTP 403, so the
 * client also sends the Sec-CH-UA / Sec-Fetch headers and the Referer of a
 * real browser session, plus the cf_clearance and ek_human cookies the
 * person pasted from their browser. The tokens come from the cache first
 * (key emapa:cookies, written by `voltis:emapa-cookies`) and fall back to
 * `voltis.emapa_cf_clearance` / `emapa_ek_human`, so they can be rotated
 * without a redeploy. Without any cookies the request still goes out
 * without a Cookie header.
 *
 * Every answer that is not a 200 GeoJSON FeatureCollection (Cloudflare 403,
 * an HTML page, a broken connection, a busy rate lock) gives null and an
 * emapa_unavailable warning, so the click falls back to Overture. Answers,
 * including empty ones, are cached for 7 days. A refusal (403, 429) or a
 * timeout pauses eMapa for 10 minutes, so pages do not wait on it again;
 * other failures are never cached.
 */
class HttpEmapaClient implements EmapaClient
{
    public const int CACHE_TTL_DAYS = 7;

    /**
     * Taken for 1 s before every request and never released, so it expires
     * on its own and all processes together send at most 1 request/s.
     */
    public const string RATE_LOCK = 'emapa:rate-limit';

    public const int LOCK_WAIT_SECONDS = 5;

    /**
     * Set after a refusal or a timeout; while it lives no request is sent.
     */
    public const string PAUSE_KEY = 'emapa:paused';

    public const int PAUSE_MINUTES = 10;

    /**
     * Cache key that holds the cookies to send with every request; its value
     * is an array ['cf_clearance' => ..., 'ek_human' => ..., 'extra' => ...]
     * and it overrides the env fallback until it is forgotten. The key is
     * read on every request, so a rotation is picked up immediately.
     */
    public const string COOKIES_KEY = 'emapa:cookies';

    /**
     * @var list<int>
     */
    private const array PAUSING_STATUSES = [403, 429];

    public const int TIMEOUT_SECONDS = 5;

    public const int CONNECT_TIMEOUT_SECONDS = 3;

    public const string USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

    public const string SEC_CH_UA = '"Chromium";v="143", "Google Chrome";v="143", "Not=A?Brand";v="99"';

    public const string SEC_CH_UA_PLATFORM = '"macOS"';

    public const string ACCEPT_LANGUAGE = 'en-US,en;q=0.9,sr;q=0.8';

    private const string BUILDING_LAYER = 'objekti';

    private const string PARCEL_LAYER = 'parcele';

    public function __construct(private EmapaFeatureMapper $mapper) {}

    public function buildingAt(float $lat, float $lng): ?EmapaBuilding
    {
        $collection = $this->fetch(self::BUILDING_LAYER, $lat, $lng);

        return $collection === null ? null : $this->mapper->building($collection);
    }

    public function parcelAt(float $lat, float $lng): ?EmapaParcel
    {
        $collection = $this->fetch(self::PARCEL_LAYER, $lat, $lng);

        return $collection === null ? null : $this->mapper->parcel($collection);
    }

    /**
     * The cache key of an answer: the layer and the point rounded to 6 decimals.
     */
    public static function cacheKey(string $layer, float $lat, float $lng): string
    {
        return "emapa:{$layer}:".sprintf('%.6f', $lng).':'.sprintf('%.6f', $lat);
    }

    /**
     * @return array<string, mixed>|null the decoded FeatureCollection; null when eMapa is unavailable
     */
    private function fetch(string $layer, float $lat, float $lng): ?array
    {
        $key = self::cacheKey($layer, $lat, $lng);
        $cached = Cache::get($key);

        if (is_array($cached)) {
            return $cached;
        }

        if (Cache::has(self::PAUSE_KEY)) {
            return null;
        }

        try {
            Cache::lock(self::RATE_LOCK, 1)->block(self::LOCK_WAIT_SECONDS);
        } catch (LockTimeoutException) {
            return $this->unavailable($layer, $lat, $lng, null, 'rate_lock_timeout');
        }

        try {
            $response = Http::withHeaders($this->browserHeaders())
                ->timeout(self::TIMEOUT_SECONDS)
                ->connectTimeout(self::CONNECT_TIMEOUT_SECONDS)
                ->get(rtrim((string) config('voltis.emapa_base_url'), '/').'/api/parcele/at', [
                    'layer' => $layer,
                    'lng' => sprintf('%.6f', $lng),
                    'lat' => sprintf('%.6f', $lat),
                ]);
        } catch (ConnectionException) {
            return $this->unavailable($layer, $lat, $lng, null, 'connection');
        } catch (RequestException $e) {
            // A 4xx/5xx whose body then failed to arrive (timeout, reset).
            return $this->unavailable($layer, $lat, $lng, $e->response->status(), 'http_status');
        }

        if ($response->status() !== 200) {
            return $this->unavailable($layer, $lat, $lng, $response->status(), 'http_status');
        }

        $body = $response->json();

        if (! is_array($body) || ($body['type'] ?? null) !== 'FeatureCollection' || ! is_array($body['features'] ?? null)) {
            return $this->unavailable($layer, $lat, $lng, $response->status(), 'invalid_body');
        }

        Cache::put($key, $body, now()->addDays(self::CACHE_TTL_DAYS));

        return $body;
    }

    /**
     * The browser headers every request carries; the Cookie is added only
     * when at least one token is configured.
     *
     * @return array<string, string>
     */
    private function browserHeaders(): array
    {
        $headers = [
            'User-Agent' => self::USER_AGENT,
            'Accept' => 'application/json, text/plain, */*',
            'Accept-Language' => self::ACCEPT_LANGUAGE,
            'Referer' => rtrim((string) config('voltis.emapa_base_url'), '/').'/',
            'Origin' => rtrim((string) config('voltis.emapa_base_url'), '/'),
            'Sec-Ch-Ua' => self::SEC_CH_UA,
            'Sec-Ch-Ua-Mobile' => '?0',
            'Sec-Ch-Ua-Platform' => self::SEC_CH_UA_PLATFORM,
            'Sec-Fetch-Dest' => 'empty',
            'Sec-Fetch-Mode' => 'cors',
            'Sec-Fetch-Site' => 'same-origin',
        ];

        $cookie = $this->cookieHeader();

        if ($cookie !== null) {
            $headers['Cookie'] = $cookie;
        }

        return $headers;
    }

    /**
     * cf_clearance and ek_human (plus any extra pairs) as a single Cookie
     * header value; null when none of the three is set. Values from the
     * cache win over the env, so a rotation through the artisan command
     * does not need a redeploy.
     */
    private function cookieHeader(): ?string
    {
        $cached = Cache::get(self::COOKIES_KEY);
        $cached = is_array($cached) ? $cached : [];

        $pairs = [];

        foreach (['cf_clearance', 'ek_human'] as $name) {
            $value = $cached[$name] ?? config('voltis.emapa_'.$name);

            if (is_string($value) && trim($value) !== '') {
                $pairs[] = $name.'='.trim($value);
            }
        }

        $extra = $cached['extra'] ?? config('voltis.emapa_extra_cookies');

        if (is_string($extra) && trim($extra) !== '') {
            $pairs[] = trim($extra, "; \t\n\r\0\x0B");
        }

        return $pairs === [] ? null : implode('; ', $pairs);
    }

    /**
     * @param  'http_status'|'connection'|'invalid_body'|'rate_lock_timeout'  $reason
     */
    private function unavailable(string $layer, float $lat, float $lng, ?int $status, string $reason): null
    {
        if ($reason === 'connection' || in_array($status, self::PAUSING_STATUSES, true)) {
            Cache::put(self::PAUSE_KEY, true, now()->addMinutes(self::PAUSE_MINUTES));
        }

        Log::warning('emapa_unavailable', [
            'layer' => $layer,
            'lat' => $lat,
            'lng' => $lng,
            'status' => $status,
            'reason' => $reason,
        ]);

        return null;
    }
}
