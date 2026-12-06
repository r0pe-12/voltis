<?php

namespace App\Services\Buildings;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Attribute coverage of the Overture buildings in `buildings` (how many have a
 * height, a floor count, a roof shape and a roof direction) and their counts
 * per source dataset and per class, plus the Markdown import report in
 * docs/reports/ that is written from them.
 *
 * Numbers are formatted for sr-Latn-ME readers (12.345; 25,0 %); a share of
 * an empty table is "–", never a division by zero.
 *
 * @phpstan-type Statistics array{total: int, with_height: int, with_num_floors: int, with_known_height: int, with_roof_shape: int, with_roof_direction: int, by_source: array<string, int>, by_class: array<string, int>}
 * @phpstan-type TableRow array{0: string, 1: string, 2: string}
 */
class BuildingStatistics
{
    private const string NO_SOURCE = '(bez izvora)';

    private const string NO_CLASS = '(bez klase)';

    private const string NO_SHARE = '–';

    /**
     * Label of each row of the summary table and the count it shows.
     *
     * @var array<string, 'total'|'with_height'|'with_num_floors'|'with_known_height'|'with_roof_shape'|'with_roof_direction'>
     */
    private const array SUMMARY_ROWS = [
        'Ukupno zgrada' => 'total',
        'Sa visinom (`height`)' => 'with_height',
        'Sa brojem spratova (`num_floors`)' => 'with_num_floors',
        'Sa poznatom visinom (`height` ili `num_floors`)' => 'with_known_height',
        'Sa oblikom krova (`roof_shape`)' => 'with_roof_shape',
        'Sa pravcem krova (`roof_direction`)' => 'with_roof_direction',
    ];

    /**
     * Counts of the whole table; a known height means a height or a floor
     * count. Buildings without a source or class are counted under
     * "(bez izvora)" and "(bez klase)"; both breakdowns are sorted by count,
     * largest first, then by name.
     *
     * @return Statistics
     */
    public function collect(): array
    {
        $counts = DB::table('buildings')
            ->selectRaw(<<<'SQL'
                count(*) as total,
                count(*) filter (where height is not null) as with_height,
                count(*) filter (where num_floors is not null) as with_num_floors,
                count(*) filter (where height is not null or num_floors is not null) as with_known_height,
                count(*) filter (where roof_shape is not null) as with_roof_shape,
                count(*) filter (where roof_direction is not null) as with_roof_direction
                SQL)
            ->sole();

        return [
            'total' => (int) $counts->total,
            'with_height' => (int) $counts->with_height,
            'with_num_floors' => (int) $counts->with_num_floors,
            'with_known_height' => (int) $counts->with_known_height,
            'with_roof_shape' => (int) $counts->with_roof_shape,
            'with_roof_direction' => (int) $counts->with_roof_direction,
            'by_source' => $this->countsBy('source', self::NO_SOURCE),
            'by_class' => $this->countsBy('class', self::NO_CLASS),
        ];
    }

    /**
     * The import report: release, import boxes, border rule, time of writing
     * (in UTC) and the summary, source and class tables.
     *
     * @param  Statistics  $stats
     * @param  string  $bbox  import boxes "xmin,ymin,xmax,ymax" joined with ";"
     */
    public static function toMarkdown(array $stats, string $release, string $bbox, CarbonImmutable $generatedAt): string
    {
        $lines = [
            '# Overture zgrade — statistika uvoza',
            '',
            "- Izdanje: `{$release}`",
            "- Okvir (xmin,ymin,xmax,ymax; više okvira odvojeno sa ;): `{$bbox}`",
            '- Granica: samo zgrade koje sijeku granicu Crne Gore (`montenegro_border`)',
            '- Napravljeno: '.$generatedAt->utc()->format('Y-m-d H:i').' UTC',
            '',
            ...self::markdownTable(['Stavka', 'Broj', 'Udio'], self::summaryRows($stats)),
            '',
            '## Po izvoru',
            '',
            ...self::markdownTable(['Izvor', 'Broj', 'Udio'], self::breakdownRows($stats['by_source'], $stats['total'])),
            '',
            '## Po klasi',
            '',
            ...self::markdownTable(['Klasa', 'Broj', 'Udio'], self::breakdownRows($stats['by_class'], $stats['total'])),
        ];

        return implode("\n", $lines)."\n";
    }

    /**
     * Rows of the summary table (Stavka | Broj | Udio), formatted.
     *
     * @param  Statistics  $stats
     * @return list<TableRow>
     */
    public static function summaryRows(array $stats): array
    {
        $rows = [];

        foreach (self::SUMMARY_ROWS as $label => $key) {
            $rows[] = [$label, self::formatCount($stats[$key]), self::formatShare($stats[$key], $stats['total'])];
        }

        return $rows;
    }

    /**
     * Rows of a breakdown table (name | Broj | Udio), formatted, in the order given.
     *
     * @param  array<string, int>  $counts
     * @return list<TableRow>
     */
    public static function breakdownRows(array $counts, int $total): array
    {
        $rows = [];

        foreach ($counts as $name => $count) {
            $rows[] = [(string) $name, self::formatCount($count), self::formatShare($count, $total)];
        }

        return $rows;
    }

    /**
     * Number of buildings per value of the column; null counts under the
     * given label. Names are compared byte by byte (collation "C"), so ties
     * are ordered the same on every database.
     *
     * @param  'source'|'class'  $column
     * @return array<string, int>
     */
    private function countsBy(string $column, string $unknown): array
    {
        $rows = DB::table('buildings')
            ->selectRaw("coalesce({$column}, ?) collate \"C\" as name, count(*) as building_count", [$unknown])
            ->groupByRaw('1')
            ->orderByDesc('building_count')
            ->orderBy('name')
            ->get();

        $counts = [];

        foreach ($rows as $row) {
            $counts[(string) $row->name] = (int) $row->building_count;
        }

        return $counts;
    }

    /**
     * Markdown table lines; a pipe or line break in a cell would end the cell
     * or the row, so it is escaped or replaced by a space.
     *
     * @param  array{string, string, string}  $header
     * @param  list<TableRow>  $rows
     * @return list<string>
     */
    private static function markdownTable(array $header, array $rows): array
    {
        $line = fn (array $cells): string => '| '.implode(' | ', array_map(
            fn (string $cell): string => str_replace(['|', "\r\n", "\r", "\n"], ['\|', ' ', ' ', ' '], $cell),
            $cells,
        )).' |';

        return [$line($header), '|---|---|---|', ...array_map($line, $rows)];
    }

    private static function formatCount(int $count): string
    {
        return number_format($count, 0, ',', '.');
    }

    private static function formatShare(int $count, int $total): string
    {
        return $total === 0 ? self::NO_SHARE : number_format($count / $total * 100, 1, ',', '.').' %';
    }
}
