<?php

namespace Tests\Feature\Assessment\Support;

use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use WeakMap;

/**
 * A fake PVGIS 5.3 that answers by URL with the recorded responses:
 * printhorizon, PVcalc, PVcalc with optimalangles=1 and tmy. URLs of other
 * hosts or other API versions get no answer, so preventStrayRequests()
 * refuses them.
 *
 * Only one callback is ever needed: down() and up() switch it through static
 * state, because a second Http::fake() would not replace the first (Laravel
 * asks every stub callback and takes the first answer that is not null) and
 * would clear Http::recorded().
 */
final class PvgisFake
{
    private const string HOST = 're.jrc.ec.europa.eu';

    private const string API_PATH = '/api/v5_3/';

    /**
     * The recorded answer of every endpoint, relative to the project root.
     *
     * @var array<'printhorizon'|'PVcalc'|'optimal'|'tmy', string>
     */
    private const array FIXTURES = [
        'printhorizon' => 'tests/Fixtures/sources/pvgis_horizon.json',
        'PVcalc' => 'tests/Fixtures/sources/pvgis_roof.json',
        'optimal' => 'tests/Feature/Assessment/Fixtures/pvgis_optimal.json',
        'tmy' => 'tests/Feature/Assessment/Fixtures/pvgis_tmy_48h.json',
    ];

    /**
     * The status every PVGIS URL gets while PVGIS is down; null while it is up.
     */
    private static ?int $downStatus = null;

    /**
     * The HTTP factories the callback is registered on. A second up() in the
     * same test only switches the state back: another Http::fake() would
     * clear the requests recorded so far.
     *
     * @var WeakMap<Factory, true>|null
     */
    private static ?WeakMap $fakedFactories = null;

    /**
     * PVGIS answers every endpoint with its recorded response.
     */
    public static function up(): void
    {
        self::$downStatus = null;
        self::$fakedFactories ??= new WeakMap;

        /** @var Factory $factory */
        $factory = Http::getFacadeRoot();

        if (isset(self::$fakedFactories[$factory])) {
            return;
        }

        self::$fakedFactories[$factory] = true;

        Http::fake(function (Request $request): ?PromiseInterface {
            $endpoint = self::endpoint($request);

            if ($endpoint === null) {
                return null;
            }

            if (self::$downStatus !== null) {
                return Http::response('', self::$downStatus);
            }

            return Http::response(self::json(self::FIXTURES[$endpoint]));
        });
    }

    /**
     * From now on every PVGIS URL gets the status, until up() is called again.
     */
    public static function down(int $status = 503): void
    {
        self::$downStatus = $status;
    }

    /**
     * The PVGIS endpoint a request goes to; null for any other URL.
     *
     * @return 'printhorizon'|'PVcalc'|'optimal'|'tmy'|null
     */
    public static function endpoint(Request $request): ?string
    {
        $url = parse_url($request->url());

        if (($url['host'] ?? null) !== self::HOST) {
            return null;
        }

        return match ($url['path'] ?? null) {
            self::API_PATH.'printhorizon' => 'printhorizon',
            self::API_PATH.'tmy' => 'tmy',
            self::API_PATH.'PVcalc' => (self::query($request)['optimalangles'] ?? null) === '1' ? 'optimal' : 'PVcalc',
            default => null,
        };
    }

    /**
     * How many recorded requests went to the endpoint.
     *
     * @param  'printhorizon'|'PVcalc'|'optimal'|'tmy'  $endpoint
     */
    public static function calls(string $endpoint): int
    {
        return Http::recorded(fn (Request $request): bool => self::endpoint($request) === $endpoint)->count();
    }

    /**
     * The query parameters of a request.
     *
     * @return array<string, string>
     */
    public static function query(Request $request): array
    {
        parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);

        /** @var array<string, string> $query */
        return $query;
    }

    /**
     * A JSON file, decoded. The path is relative to the project root and does
     * not go through the application, so datasets can use it too.
     *
     * @return array<string, mixed>
     */
    public static function json(string $relativePath): array
    {
        /** @var array<string, mixed> $decoded */
        $decoded = json_decode(
            (string) file_get_contents(dirname(__DIR__, 4).'/'.$relativePath),
            associative: true,
            flags: JSON_THROW_ON_ERROR,
        );

        return $decoded;
    }
}
