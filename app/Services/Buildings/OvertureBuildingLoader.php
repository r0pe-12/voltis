<?php

namespace App\Services\Buildings;

use App\Support\Geo;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Grammar;
use Illuminate\Support\Facades\DB;
use JsonException;
use RuntimeException;

/**
 * Loads Overture buildings from the NDJSON that scripts/load_buildings.sh
 * writes (one {id, class, height, num_floors, roof_shape, roof_direction,
 * source, geometry} object per line; geometry is a GeoJSON object or a JSON
 * string holding one) into `buildings`.
 *
 * Lines are read one at a time and written in chunks through the session's
 * temporary table buildings_load, where PostGIS repairs each outline
 * (ST_MakeValid, polygons only, always a multipolygon) before the chunk is
 * upserted by id, keeping only buildings that intersect montenegro_border.
 * Buildings missing from a newer file are never deleted (roofs refer to them).
 * Unknown attributes stay null: a height or floor count that is not positive,
 * a roof direction outside [0, 360) and a value its column cannot hold (text
 * longer than the varchar limit, a number beyond single precision or a floor
 * count beyond smallint) count as unknown.
 *
 * @phpstan-type BuildingRow array{id: string, geom: Expression, class: ?string, height: ?float, num_floors: ?int, roof_shape: ?string, roof_direction: ?float, source: ?string, imported_at: CarbonInterface}
 */
class OvertureBuildingLoader
{
    private const int CHUNK_SIZE = 500;

    /**
     * A closed outer ring needs at least four positions.
     */
    private const int MIN_OUTER_RING_POSITIONS = 4;

    /**
     * Largest value of the smallint column buildings.num_floors.
     */
    private const int MAX_NUM_FLOORS = 32767;

    /**
     * Length limit of the varchar columns buildings.class, roof_shape and source.
     */
    private const int MAX_TEXT_LENGTH = 255;

    private const string INVALID_LINE = 'neispravna linija';

    private const string MISSING_ID = 'nema id';

    private const string INVALID_GEOMETRY = 'neispravna geometrija';

    /**
     * @throws MissingBorder when montenegro_border is empty (checked before the file is read)
     * @throws RuntimeException when the file cannot be read
     */
    public function load(string $path): BuildingLoadReport
    {
        if (! DB::table('montenegro_border')->exists()) {
            throw new MissingBorder;
        }

        $handle = is_file($path) && is_readable($path) ? fopen($path, 'rb') : false;

        if ($handle === false) {
            throw new RuntimeException("Cannot read the buildings file [{$path}].");
        }

        $fileName = basename($path);
        $importedAt = now();
        /** @var array<int, string> $skipped reason by line number */
        $skipped = [];
        /** @var list<array{loaded: int, outside_border: int, skipped: array<int, string>}> $chunks */
        $chunks = [];
        /** @var array<string, BuildingRow> $rows the current chunk by id; a later line of the same id wins */
        $rows = [];
        /** @var array<string, int> $lineNumbers line of each row of the current chunk */
        $lineNumbers = [];

        DB::statement('create temporary table if not exists buildings_load (like buildings including defaults)');
        DB::statement('truncate buildings_load');

        try {
            $lineNumber = 0;

            while (($line = fgets($handle)) !== false) {
                $lineNumber++;
                $row = $this->parse($line, $importedAt);

                if ($row === null) {
                    continue;
                }

                if (is_string($row)) {
                    $skipped[$lineNumber] = $row;

                    continue;
                }

                $rows[$row['id']] = $row;
                $lineNumbers[$row['id']] = $lineNumber;

                if (count($rows) >= self::CHUNK_SIZE) {
                    $chunks[] = $this->writeChunk($rows, $lineNumbers);
                    $rows = [];
                    $lineNumbers = [];
                }
            }

            $chunks[] = $this->writeChunk($rows, $lineNumbers);
        } finally {
            fclose($handle);
        }

        $skipped = array_replace($skipped, ...array_column($chunks, 'skipped'));
        ksort($skipped);

        return new BuildingLoadReport(
            loaded: array_sum(array_column($chunks, 'loaded')),
            outsideBorder: array_sum(array_column($chunks, 'outside_border')),
            skipped: array_map(
                fn (int $line, string $reason): string => "{$fileName}:{$line} {$reason}",
                array_keys($skipped),
                array_values($skipped),
            ),
        );
    }

    /**
     * Writes the chunk to buildings_load, upserts the rows that intersect the
     * border into buildings and empties buildings_load again. A row whose
     * outline has no area left after the repair is skipped as an invalid
     * geometry, not counted as outside the border.
     *
     * @param  array<string, BuildingRow>  $rows
     * @param  array<string, int>  $lineNumbers
     * @return array{loaded: int, outside_border: int, skipped: array<int, string>}
     */
    private function writeChunk(array $rows, array $lineNumbers): array
    {
        if ($rows === []) {
            return ['loaded' => 0, 'outside_border' => 0, 'skipped' => []];
        }

        DB::table('buildings_load')->insert(array_values($rows));

        /** @var list<string> $emptyIds */
        $emptyIds = DB::table('buildings_load')->whereRaw('ST_IsEmpty(geom)')->pluck('id')->all();

        $kept = DB::affectingStatement(<<<'SQL'
            insert into buildings (id, geom, class, height, num_floors, roof_shape, roof_direction, source, imported_at)
            select l.id, l.geom, l.class, l.height, l.num_floors, l.roof_shape, l.roof_direction, l.source, l.imported_at
            from buildings_load l
            where exists (select 1 from montenegro_border b where ST_Intersects(b.geom, l.geom))
            on conflict (id) do update set
                geom = excluded.geom,
                class = excluded.class,
                height = excluded.height,
                num_floors = excluded.num_floors,
                roof_shape = excluded.roof_shape,
                roof_direction = excluded.roof_direction,
                source = excluded.source,
                imported_at = excluded.imported_at
            SQL);

        DB::statement('truncate buildings_load');

        $skipped = [];

        foreach ($emptyIds as $id) {
            $skipped[$lineNumbers[$id]] = self::INVALID_GEOMETRY;
        }

        return [
            'loaded' => $kept,
            'outside_border' => count($rows) - count($emptyIds) - $kept,
            'skipped' => $skipped,
        ];
    }

    /**
     * The row of a line, the reason to skip it, or null for an empty line.
     *
     * @return BuildingRow|string|null
     */
    private function parse(string $line, CarbonInterface $importedAt): array|string|null
    {
        $line = trim($line);

        if ($line === '') {
            return null;
        }

        try {
            $building = json_decode($line, true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return self::INVALID_LINE;
        }

        if (! is_array($building) || ($building !== [] && array_is_list($building))) {
            return self::INVALID_LINE;
        }

        $id = $building['id'] ?? null;

        if (! is_string($id) || trim($id) === '') {
            return self::MISSING_ID;
        }

        $geometry = $this->geometry($building['geometry'] ?? null);

        if ($geometry === null) {
            return self::INVALID_GEOMETRY;
        }

        return [
            'id' => $id,
            'geom' => $this->repairedGeometry($geometry),
            'class' => $this->text($building['class'] ?? null),
            'height' => $this->height($building['height'] ?? null),
            'num_floors' => $this->floorCount($building['num_floors'] ?? null),
            'roof_shape' => $this->text($building['roof_shape'] ?? null),
            'roof_direction' => $this->direction($building['roof_direction'] ?? null),
            'source' => $this->text($building['source'] ?? null),
            'imported_at' => $importedAt,
        ];
    }

    /**
     * The GeoJSON Polygon or MultiPolygon with two-dimensional positions; null
     * when the value is no such geometry, a position is not two finite numbers
     * or an outer ring has fewer than four positions.
     *
     * @return array{type: 'Polygon'|'MultiPolygon', coordinates: list<mixed>}|null
     */
    private function geometry(mixed $geometry): ?array
    {
        if (is_string($geometry)) {
            try {
                $geometry = json_decode($geometry, true, flags: JSON_THROW_ON_ERROR);
            } catch (JsonException) {
                return null;
            }
        }

        if (! is_array($geometry) || ! is_array($geometry['coordinates'] ?? null)) {
            return null;
        }

        $type = $geometry['type'] ?? null;
        $polygons = match ($type) {
            'Polygon' => [$geometry['coordinates']],
            'MultiPolygon' => $geometry['coordinates'],
            default => null,
        };

        if ($polygons === null || $polygons === [] || ! array_is_list($polygons)) {
            return null;
        }

        $normalized = [];

        foreach ($polygons as $rings) {
            $polygon = $this->polygon($rings);

            if ($polygon === null) {
                return null;
            }

            $normalized[] = $polygon;
        }

        return $type === 'Polygon'
            ? ['type' => 'Polygon', 'coordinates' => $normalized[0]]
            : ['type' => 'MultiPolygon', 'coordinates' => $normalized];
    }

    /**
     * @return list<list<array{float, float}>>|null
     */
    private function polygon(mixed $rings): ?array
    {
        if (! is_array($rings) || $rings === [] || ! array_is_list($rings)) {
            return null;
        }

        $normalized = [];

        foreach ($rings as $index => $ring) {
            $positions = $this->ring($ring);

            if ($positions === null || ($index === 0 && count($positions) < self::MIN_OUTER_RING_POSITIONS)) {
                return null;
            }

            $normalized[] = $positions;
        }

        return $normalized;
    }

    /**
     * The ring's [longitude, latitude] pairs; a third (elevation) ordinate is dropped.
     *
     * @return list<array{float, float}>|null
     */
    private function ring(mixed $ring): ?array
    {
        if (! is_array($ring) || ! array_is_list($ring)) {
            return null;
        }

        $positions = [];

        foreach ($ring as $position) {
            if (! is_array($position) || ! array_is_list($position) || count($position) < 2) {
                return null;
            }

            [$lng, $lat] = $position;

            if (! $this->isFiniteNumber($lng) || ! $this->isFiniteNumber($lat)) {
                return null;
            }

            $positions[] = [(float) $lng, (float) $lat];
        }

        return $positions;
    }

    /**
     * The outline repaired by PostGIS: valid, polygons only, a multipolygon in 4326.
     * The GeoJSON enters the SQL escaped by Geo; like Geo, the expression
     * implements the contract itself because the query builder's Expression
     * class takes only literal strings.
     *
     * @param  array{type: 'Polygon'|'MultiPolygon', coordinates: list<mixed>}  $geometry
     */
    private function repairedGeometry(array $geometry): Expression
    {
        $repaired = sprintf(
            'ST_CollectionExtract(ST_MakeValid(%s), 3)',
            DB::getQueryGrammar()->getValue(Geo::fromGeoJson($geometry)),
        );

        return Geo::multi(new class($repaired) implements Expression
        {
            public function __construct(private readonly string $sql) {}

            public function getValue(Grammar $grammar): string
            {
                return $this->sql;
            }
        });
    }

    private function text(mixed $value): ?string
    {
        return is_string($value) && trim($value) !== '' && mb_strlen($value) <= self::MAX_TEXT_LENGTH ? $value : null;
    }

    private function height(mixed $value): ?float
    {
        $height = $this->real($this->number($value));

        return $height !== null && $height > 0 ? $height : null;
    }

    private function floorCount(mixed $value): ?int
    {
        $number = $this->number($value);

        return $number !== null && $number > 0 && floor($number) === $number && $number <= self::MAX_NUM_FLOORS
            ? (int) $number
            : null;
    }

    /**
     * Checked as the column stores it, so a direction just below 360 that
     * rounds up to 360 in single precision counts as unknown.
     */
    private function direction(mixed $value): ?float
    {
        $direction = $this->real($this->number($value));

        return $direction !== null && $direction >= 0 && $direction < 360 ? $direction : null;
    }

    /**
     * The number rounded to single precision, as the real columns height and
     * roof_direction store it; null when it is too large for them. A value
     * too close to zero becomes 0 here, where PostgreSQL would reject it.
     */
    private function real(?float $number): ?float
    {
        if ($number === null) {
            return null;
        }

        $single = unpack('g', pack('g', $number));

        return is_array($single) && is_float($single[1] ?? null) && is_finite($single[1]) ? $single[1] : null;
    }

    private function number(mixed $value): ?float
    {
        return $this->isFiniteNumber($value) || (is_string($value) && is_numeric($value) && is_finite((float) $value))
            ? (float) $value
            : null;
    }

    private function isFiniteNumber(mixed $value): bool
    {
        return is_int($value) || (is_float($value) && is_finite($value));
    }
}
