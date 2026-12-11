<?php

namespace App\Services\Monitoring;

/**
 * The checked days of one production entry (`csv` or `manual`), in the shape of
 * resources/js/fixtures/production-preview.json.
 */
final readonly class ProductionPreview
{
    /**
     * @param  list<ImportRow>  $rows
     */
    public function __construct(
        public string $source,
        public array $rows,
    ) {}

    /**
     * The number of rows of each status.
     *
     * @return array{new: int, replace: int, unchanged: int, error: int}
     */
    public function summary(): array
    {
        $counts = array_count_values(array_map(fn (ImportRow $row): string => $row->status, $this->rows));

        return [
            'new' => $counts[ImportRow::NEW] ?? 0,
            'replace' => $counts[ImportRow::REPLACE] ?? 0,
            'unchanged' => $counts[ImportRow::UNCHANGED] ?? 0,
            'error' => $counts[ImportRow::ERROR] ?? 0,
        ];
    }

    /**
     * @return array{dry_run: bool, source: string, rows: list<array{line: ?int, input: ?string, day: ?string, kwh: ?float, status: string, previous_kwh: ?float, error: ?string}>, summary: array{new: int, replace: int, unchanged: int, error: int}, written: int}
     */
    public function toArray(bool $dryRun, int $written): array
    {
        return [
            'dry_run' => $dryRun,
            'source' => $this->source,
            'rows' => array_map(fn (ImportRow $row): array => $row->toArray(), $this->rows),
            'summary' => $this->summary(),
            'written' => $written,
        ];
    }
}
