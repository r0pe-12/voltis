<?php

namespace App\Services\Monitoring;

use App\Models\ActualProduction;
use App\Models\Roof;
use Illuminate\Support\Facades\DB;

/**
 * Turns a CSV or one manually entered day into a preview of actual production
 * with the outcome of every row, and writes the new and replaced days. A day
 * may be today but not in the future, and at most kwp × 24 kWh (the physical
 * maximum; it catches an inverter export in Wh).
 */
class ProductionImport
{
    public function __construct(private readonly ProductionCsv $csv) {}

    public function fromCsv(Roof $roof, string $csv): ProductionPreview
    {
        $rows = array_map(
            fn (array $line): ImportRow => new ImportRow($line['line'], $line['input'], $line['day'], $line['kwh'], ImportRow::ERROR, null, $line['error']),
            $this->csv->lines($csv),
        );

        return new ProductionPreview('csv', $this->check($roof, $rows));
    }

    public function fromDay(Roof $roof, string $day, float $kwh): ProductionPreview
    {
        return new ProductionPreview('manual', $this->check($roof, [new ImportRow(null, null, $day, $kwh, ImportRow::ERROR, null, null)]));
    }

    /**
     * Upserts the new and replaced days of the preview in one transaction.
     *
     * @return int the number of days written
     */
    public function write(Roof $roof, ProductionPreview $preview): int
    {
        $values = [];

        foreach ($preview->rows as $row) {
            if ($row->status === ImportRow::NEW || $row->status === ImportRow::REPLACE) {
                $values[] = [
                    'roof_id' => $roof->id,
                    'day' => $row->day,
                    'kwh' => $row->kwh,
                    'source' => $preview->source,
                    'created_at' => now(),
                ];
            }
        }

        if ($values === []) {
            return 0;
        }

        DB::transaction(fn () => DB::table('actual_production')->upsert($values, ActualProduction::KEY_COLUMNS, ['kwh', 'source', 'created_at']));

        return count($values);
    }

    /**
     * The domain checks of the rows without an error, in order, then the status
     * of the rows that passed against the stored days.
     *
     * @param  list<ImportRow>  $rows
     * @return list<ImportRow>
     */
    private function check(Roof $roof, array $rows): array
    {
        $today = LocalDay::today()->format('Y-m-d');
        $maximum = round($roof->kwp * 24, 3);
        $seen = [];
        $checked = [];

        foreach ($rows as $row) {
            $error = $row->error;

            if ($error === null) {
                $error = match (true) {
                    $row->kwh < 0 => 'negative_value',
                    $row->day > $today => 'future_day',
                    round((float) $row->kwh, 3) > $maximum => 'exceeds_capacity',
                    isset($seen[$row->day]) => 'duplicate_day',
                    default => null,
                };
            }

            if ($error === null) {
                $seen[(string) $row->day] = true;
            }

            $checked[] = [$row, $error];
        }

        $stored = $this->stored($roof, array_keys($seen));

        return array_map(function (array $pair) use ($stored): ImportRow {
            /** @var ImportRow $row */
            [$row, $error] = $pair;

            if ($error !== null) {
                return new ImportRow($row->line, $row->input, $row->day, $row->kwh, ImportRow::ERROR, null, $error);
            }

            $previous = $stored[(string) $row->day] ?? null;
            $status = match (true) {
                $previous === null => ImportRow::NEW,
                $previous === round((float) $row->kwh, 3) => ImportRow::UNCHANGED,
                default => ImportRow::REPLACE,
            };

            return new ImportRow($row->line, $row->input, $row->day, $row->kwh, $status, $status === ImportRow::REPLACE ? $previous : null, null);
        }, $checked);
    }

    /**
     * The stored kWh of the given days, rounded to 3 decimals, keyed by day.
     *
     * @param  list<string>  $days
     * @return array<string, float>
     */
    private function stored(Roof $roof, array $days): array
    {
        if ($days === []) {
            return [];
        }

        return DB::table('actual_production')
            ->where('roof_id', $roof->id)
            ->whereIn('day', $days)
            ->selectRaw("to_char(day, 'YYYY-MM-DD') as day, kwh::double precision as kwh")
            ->pluck('kwh', 'day')
            ->map(fn (mixed $kwh): float => round((float) $kwh, 3))
            ->all();
    }
}
