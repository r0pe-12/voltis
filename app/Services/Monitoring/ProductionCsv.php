<?php

namespace App\Services\Monitoring;

/**
 * Splits a production CSV (`date,kWh`) into rows. The delimiter is `;` when the
 * first non-empty line has one (then the decimal separator is a comma),
 * otherwise `,`. Dates are `2026-11-21`, `21.11.2026`, `21.11.2026.` or
 * `3.12.2026.`. A first non-empty line without a digit in its first cell is a
 * header. A BOM, CRLF and empty lines are ignored; empty cells after the second
 * are dropped (a spreadsheet export), an empty second cell is `empty_value`.
 */
class ProductionCsv
{
    private const string ISO_DATE = '/^(\d{4})-(\d{2})-(\d{2})$/';

    private const string LOCAL_DATE = '/^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/';

    private const string NUMBER = '/^-?\d+(\.\d+)?$/';

    /**
     * The data rows with their physical line (from 1); the first error of a row wins.
     *
     * @return list<array{line: int, input: string, day: ?string, kwh: ?float, error: ?string}>
     */
    public function lines(string $csv): array
    {
        $csv = (string) preg_replace('/^\x{FEFF}/u', '', $csv);
        $delimiter = null;
        $rows = [];

        foreach (preg_split('/\R/', $csv) ?: [] as $index => $input) {
            if (trim($input) === '') {
                continue;
            }

            $isFirst = $delimiter === null;
            $delimiter ??= str_contains($input, ';') ? ';' : ',';
            $cells = array_map(fn (?string $cell): string => trim((string) $cell), str_getcsv($input, $delimiter, '"', ''));

            if ($isFirst && ! preg_match('/\d/', $cells[0])) {
                continue;
            }

            $rows[] = ['line' => $index + 1, 'input' => $input, ...$this->parse($cells, $delimiter)];
        }

        return $rows;
    }

    /**
     * @param  list<string>  $cells
     * @return array{day: ?string, kwh: ?float, error: ?string}
     */
    private function parse(array $cells, string $delimiter): array
    {
        $cells = [...array_slice($cells, 0, 2), ...array_filter(array_slice($cells, 2), fn (string $cell): bool => $cell !== '')];

        if (count($cells) !== 2) {
            return ['day' => null, 'kwh' => null, 'error' => 'invalid_format'];
        }

        $day = $this->day($cells[0]);

        if ($day === null) {
            return ['day' => null, 'kwh' => null, 'error' => 'invalid_date'];
        }

        if ($cells[1] === '') {
            return ['day' => $day, 'kwh' => null, 'error' => 'empty_value'];
        }

        $number = $delimiter === ';' ? str_replace(',', '.', $cells[1]) : $cells[1];

        if (! preg_match(self::NUMBER, $number)) {
            return ['day' => $day, 'kwh' => null, 'error' => 'invalid_number'];
        }

        return ['day' => $day, 'kwh' => (float) $number, 'error' => null];
    }

    /**
     * The `Y-m-d` day of a date cell, or null when it is not a real date.
     */
    private function day(string $cell): ?string
    {
        if (preg_match(self::ISO_DATE, $cell, $parts)) {
            [, $year, $month, $day] = $parts;
        } elseif (preg_match(self::LOCAL_DATE, $cell, $parts)) {
            [, $day, $month, $year] = $parts;
        } else {
            return null;
        }

        if (! checkdate((int) $month, (int) $day, (int) $year)) {
            return null;
        }

        return sprintf('%04d-%02d-%02d', (int) $year, (int) $month, (int) $day);
    }
}
