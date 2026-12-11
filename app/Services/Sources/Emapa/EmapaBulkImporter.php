<?php

namespace App\Services\Sources\Emapa;

use App\Support\Geo;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Imports the downloaded eMapa bulk files into the addresses and streets
 * tables; it never calls eMapa itself.
 *
 * Each NDJSON line is one grid cell: {"bbox": "<EPSG:3857>", "body": "<GeoJSON
 * FeatureCollection as a string>"}. Only the bbox is in Web Mercator: feature
 * geometry is WGS-84 lon/lat and is stored as it is. Neighbouring cells repeat
 * the features on their border, so the rows of a file are deduplicated before
 * the upsert (Postgres refuses to update the same row twice in one statement).
 */
final class EmapaBulkImporter
{
    private const string SOURCE = 'emapa';

    private const int ADDRESS_CHUNK = 500;

    private const int STREET_CHUNK = 100;

    private const string INVALID_LINE = 'neispravna linija';

    private const string INVALID_FEATURE = 'neispravan feature';

    /**
     * Import every voltis-emapa-<area>-addresses.ndjson and
     * voltis-emapa-<area>-streets.ndjson file directly in the directory.
     */
    public function import(string $directory): EmapaImportReport
    {
        $paths = [
            ...(glob("{$directory}/voltis-emapa-*-addresses.ndjson") ?: []),
            ...(glob("{$directory}/voltis-emapa-*-streets.ndjson") ?: []),
        ];
        sort($paths);

        $written = ['addresses' => 0, 'streets' => 0];
        $skipped = [];

        foreach ($paths as $path) {
            $layer = str_ends_with($path, '-addresses.ndjson') ? 'addresses' : 'streets';

            [$rows, $fileSkipped] = $this->read($path, $layer);

            $this->write($layer, $rows);

            $written[$layer] += count($rows);
            $skipped = [...$skipped, ...$fileSkipped];
        }

        return new EmapaImportReport(count($paths), $written['addresses'], $written['streets'], $skipped);
    }

    /**
     * Read a file line by line; a later copy of a feature replaces an earlier one.
     *
     * @param  'addresses'|'streets'  $layer
     * @return array{0: list<array<string, mixed>>, 1: list<string>} rows and skipped "<file>:<line> <reason>"
     */
    private function read(string $path, string $layer): array
    {
        $modifiedAt = filemtime($path);
        $handle = fopen($path, 'r');

        if ($modifiedAt === false || $handle === false) {
            throw new RuntimeException("Cannot read the eMapa file {$path}.");
        }

        $fetchedAt = CarbonImmutable::createFromTimestamp($modifiedAt, 'UTC');
        $name = basename($path);
        $rows = [];
        $skipped = [];
        $lineNumber = 0;

        try {
            while (($line = fgets($handle)) !== false) {
                $lineNumber++;

                if (trim($line) === '') {
                    continue;
                }

                $features = $this->features($line);

                if ($features === null) {
                    $skipped[] = "{$name}:{$lineNumber} ".self::INVALID_LINE;

                    continue;
                }

                foreach ($features as $feature) {
                    $keyed = $layer === 'addresses'
                        ? $this->address($feature, $fetchedAt)
                        : $this->street($feature, $fetchedAt);

                    if ($keyed === null) {
                        $skipped[] = "{$name}:{$lineNumber} ".self::INVALID_FEATURE;

                        continue;
                    }

                    $rows[$keyed[0]] = $keyed[1];
                }
            }
        } finally {
            fclose($handle);
        }

        return [array_values($rows), $skipped];
    }

    /**
     * Features of a cell line, or null when the line is not a cell with a FeatureCollection.
     *
     * @return list<mixed>|null
     */
    private function features(string $line): ?array
    {
        $cell = json_decode($line, true);
        $body = is_array($cell) && is_string($cell['body'] ?? null) ? json_decode($cell['body'], true) : null;
        $features = is_array($body) && ($body['type'] ?? null) === 'FeatureCollection' ? ($body['features'] ?? null) : null;

        return is_array($features) && array_is_list($features) ? $features : null;
    }

    /**
     * Address row keyed by label and point rounded to 6 decimals (the unique key
     * of the table); null unless the feature is a Point inside the lon/lat range
     * with a non-blank label.
     *
     * @return array{0: string, 1: array<string, mixed>}|null
     */
    private function address(mixed $feature, CarbonImmutable $fetchedAt): ?array
    {
        $geometry = is_array($feature) ? ($feature['geometry'] ?? null) : null;
        $coordinates = is_array($geometry) && ($geometry['type'] ?? null) === 'Point' ? ($geometry['coordinates'] ?? null) : null;
        $label = is_array($feature) ? ($feature['properties']['address'] ?? null) : null;
        $number = is_array($feature) ? ($feature['properties']['number'] ?? null) : null;

        if (! $this->isPosition($coordinates) || ! is_string($label) || trim($label) === '') {
            return null;
        }

        [$lng, $lat] = $coordinates;
        $roundedLat = round($lat, 6);
        $roundedLng = round($lng, 6);
        $key = $label.'|'.sprintf('%.6f', $roundedLat).'|'.sprintf('%.6f', $roundedLng);

        return [$key, [
            'label' => $label,
            ...AddressLabel::parse($label, is_string($number) ? $number : null),
            'lat' => $roundedLat,
            'lng' => $roundedLng,
            'point' => Geo::point($lat, $lng),
            'source' => self::SOURCE,
            'fetched_at' => $fetchedAt,
        ]];
    }

    /**
     * Street row keyed by its eMapa id; null unless the feature has an integer
     * id, a string name and a LineString or MultiLineString with points.
     *
     * @return array{0: string, 1: array<string, mixed>}|null
     */
    private function street(mixed $feature, CarbonImmutable $fetchedAt): ?array
    {
        $id = is_array($feature) ? ($feature['id'] ?? $feature['properties']['id'] ?? null) : null;
        $name = is_array($feature) ? ($feature['properties']['name'] ?? null) : null;
        $geometry = is_array($feature) ? ($feature['geometry'] ?? null) : null;

        if (! is_int($id) || ! is_string($name) || ! is_array($geometry) || ! $this->hasLines($geometry)) {
            return null;
        }

        return [(string) $id, [
            'id' => $id,
            'name' => $name,
            'geom' => Geo::multi(Geo::fromGeoJson($geometry)),
            'source' => self::SOURCE,
            'fetched_at' => $fetchedAt,
        ]];
    }

    /**
     * A LineString or a non-empty MultiLineString whose every line has at least
     * two valid positions.
     *
     * @param  array<mixed>  $geometry
     */
    private function hasLines(array $geometry): bool
    {
        $lines = match ($geometry['type'] ?? null) {
            'LineString' => [$geometry['coordinates'] ?? null],
            'MultiLineString' => $geometry['coordinates'] ?? null,
            default => null,
        };

        if (! is_array($lines) || $lines === [] || ! array_is_list($lines)) {
            return false;
        }

        foreach ($lines as $line) {
            if (! is_array($line) || ! array_is_list($line) || count($line) < 2) {
                return false;
            }

            foreach ($line as $position) {
                if (! $this->isPosition($position)) {
                    return false;
                }
            }
        }

        return true;
    }

    /**
     * A [lng, lat] pair of finite numbers within -180..180 and -90..90.
     *
     * @phpstan-assert-if-true array{0: int|float, 1: int|float} $position
     */
    private function isPosition(mixed $position): bool
    {
        if (! is_array($position) || ! array_is_list($position) || count($position) !== 2) {
            return false;
        }

        [$lng, $lat] = $position;

        return (is_int($lng) || is_float($lng)) && (is_int($lat) || is_float($lat))
            && is_finite($lng) && is_finite($lat)
            && abs($lng) <= 180 && abs($lat) <= 90;
    }

    /**
     * Upsert the rows of one file in a single transaction.
     *
     * @param  'addresses'|'streets'  $layer
     * @param  list<array<string, mixed>>  $rows
     */
    private function write(string $layer, array $rows): void
    {
        DB::transaction(function () use ($layer, $rows): void {
            if ($layer === 'addresses') {
                foreach (array_chunk($rows, self::ADDRESS_CHUNK) as $chunk) {
                    DB::table('addresses')->upsert($chunk, ['label', 'lat', 'lng'], ['settlement', 'street', 'house_no', 'point', 'source', 'fetched_at']);
                }

                return;
            }

            foreach (array_chunk($rows, self::STREET_CHUNK) as $chunk) {
                DB::table('streets')->upsert($chunk, ['id'], ['name', 'geom', 'source', 'fetched_at']);
            }
        });
    }
}
