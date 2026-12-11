<?php

namespace Tests\Feature\Series;

use App\Models\Roof;
use Closure;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

/**
 * Recorded source answers, fakes and roofs shared by the tests of the series
 * stream. The recordings and the terrain horizon are read from files without
 * the application, so they may also be used while datasets are built; the
 * tests of the stream create roofs only through showcaseRoof() and roof().
 */
final class SeriesFixtures
{
    /**
     * The recorded Open-Meteo forecast of one location (an object, 384 hours,
     * 2026-11-20T00:00 – 2026-12-05T23:00 UTC).
     *
     * @return array<string, mixed>
     */
    public static function forecast(): array
    {
        return self::read('om_forecast.json');
    }

    /**
     * What Open-Meteo answers for $count locations: a list of copies of the
     * recorded forecast. Copy i (from 0) has every temperature raised by
     * 10 * i °C and latitude 42.44441 + i, so the copies can be told apart.
     *
     * @return list<array<string, mixed>>
     */
    public static function forecastForLocations(int $count): array
    {
        $locations = [];

        for ($i = 0; $i < $count; $i++) {
            $location = self::forecast();
            $location['latitude'] = 42.44441 + $i;
            $location['hourly']['temperature_2m'] = array_map(
                fn (int|float|null $temperature): int|float|null => $temperature === null ? null : $temperature + 10 * $i,
                $location['hourly']['temperature_2m'],
            );
            $locations[] = $location;
        }

        return $locations;
    }

    /**
     * The recorded Open-Meteo satellite radiation of one location (360 hours,
     * 2026-11-20T00:00 – 2026-12-04T23:00 UTC; the last 14 hours are null,
     * not processed yet).
     *
     * @return array<string, mixed>
     */
    public static function satellite(): array
    {
        return self::read('om_satellite.json');
    }

    /**
     * An Http::fake callback for pv-engine /simulate: every roof of the request
     * gets every hour of the series of its cell with kWh = GHI / 1000, as
     * {"results": [{"roof_id", "hours": [{"ts", "kwh"}…]}…]}.
     *
     * A malformed request fails loudly instead of getting an empty answer: a
     * body without roofs or series, or a roof whose cell is not in series,
     * throws an ErrorException (undefined array key) out of the HTTP call.
     *
     * @return Closure(Request): PromiseInterface
     */
    public static function pvEngineEcho(): Closure
    {
        return function (Request $request): PromiseInterface {
            $series = $request['series'];

            $results = array_map(fn (array $roof): array => [
                'roof_id' => $roof['id'],
                'hours' => array_map(fn (array $hour): array => [
                    'ts' => $hour['ts'],
                    'kwh' => round($hour['ghi'] / 1000, 4),
                ], $series[$roof['cell']]),
            ], $request['roofs']);

            return Http::response(['results' => $results]);
        };
    }

    /**
     * The terrain horizon of roof 2090/144: `horizon.terrain_36_from_north_cw`
     * from docs/design/data/real-data.json, 36 elevations from north,
     * clockwise (the first is 3.8, the ninth 5.3).
     *
     * @return list<float>
     */
    public static function terrain36(): array
    {
        $path = dirname(__DIR__, 3).'/docs/design/data/real-data.json';
        $data = json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);

        return array_values(array_map(
            fn (int|float $elevation): float => (float) $elevation,
            $data['horizon']['terrain_36_from_north_cw'],
        ));
    }

    /**
     * The showcase roof 2090/144 with the terrain horizon stored explicitly.
     *
     * @param  array<string, mixed>  $attributes
     */
    public static function showcaseRoof(array $attributes = []): Roof
    {
        return Roof::factory()->showcase()->create(['horizon_json' => self::terrain36(), ...$attributes]);
    }

    /**
     * An ordinary (not showcase) roof in cell 42.4375_19.2875: tilt 30°,
     * aspect 0° (south), 3 kWp, with the terrain horizon stored explicitly.
     *
     * @param  array<string, mixed>  $attributes
     */
    public static function roof(array $attributes = []): Roof
    {
        return Roof::factory()->create([
            'tilt_deg' => 30,
            'aspect_deg' => 0,
            'kwp' => 3.0,
            'grid_cell' => '42.4375_19.2875',
            'horizon_json' => self::terrain36(),
            ...$attributes,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private static function read(string $file): array
    {
        $path = dirname(__DIR__, 2).'/Fixtures/sources/'.$file;

        return json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
    }
}
