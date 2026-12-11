<?php

use App\Models\Roof;
use App\Services\Monitoring\ImportRow;
use App\Services\Monitoring\ProductionImport;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Monitoring\MonitoringFixtures;
use Tests\Feature\Monitoring\PreviewFixtures;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T09:45:49Z'));
    $this->roof = Roof::factory()->showcase()->create();
    MonitoringFixtures::actual($this->roof->id, '2026-11-23', 3.2);
    $this->import = app(ProductionImport::class);
});

/**
 * The row of a preview with the given physical line.
 *
 * @param  list<ImportRow>  $rows
 */
function rowAtLine(array $rows, int $line): ImportRow
{
    return collect($rows)->firstOrFail(fn (ImportRow $row): bool => $row->line === $line);
}

it('previews the design example without writing', function (): void {
    $preview = $this->import->fromCsv($this->roof, PreviewFixtures::designCsv());

    expect($preview->rows)->toHaveCount(13)
        ->and($preview->summary())->toBe(['new' => 11, 'replace' => 1, 'unchanged' => 0, 'error' => 1]);

    $replaced = rowAtLine($preview->rows, 4);
    expect($replaced->day)->toBe('2026-11-23')
        ->and($replaced->kwh)->toEqualWithDelta(3.0, 0.001)
        ->and($replaced->status)->toBe('replace')
        ->and($replaced->previousKwh)->toEqualWithDelta(3.2, 0.001);

    $empty = rowAtLine($preview->rows, 8);
    expect($empty->day)->toBe('2026-11-27')
        ->and($empty->kwh)->toBeNull()
        ->and($empty->status)->toBe('error')
        ->and($empty->error)->toBe('empty_value')
        ->and($empty->input)->toBe('2026-11-27,')
        ->and(DB::table('actual_production')->count())->toBe(1);
});

it('reads a spreadsheet export in the local format', function (): void {
    $preview = $this->import->fromCsv($this->roof, "\u{FEFF}datum;kWh\r\n21.11.2026.;9,1\r\n22.11.2026;3,6\r\n3.12.2026.;10,84\r\n\r\n");

    expect($preview->rows)->toHaveCount(3)
        ->and(array_map(fn (ImportRow $row): string => $row->status, $preview->rows))->toBe(['new', 'new', 'new'])
        ->and(array_map(fn (ImportRow $row): ?int => $row->line, $preview->rows))->toBe([2, 3, 4])
        ->and(array_map(fn (ImportRow $row): ?string => $row->day, $preview->rows))->toBe(['2026-11-21', '2026-11-22', '2026-12-03'])
        ->and($preview->rows[0]->kwh)->toEqualWithDelta(9.1, 0.001)
        ->and($preview->rows[1]->kwh)->toEqualWithDelta(3.6, 0.001)
        ->and($preview->rows[2]->kwh)->toEqualWithDelta(10.84, 0.001);
});

it('accepts a file without a header and a trailing empty cell', function (): void {
    $preview = $this->import->fromCsv($this->roof, "2026-11-21,9.1,\n2026-11-22,3.6");

    expect(array_map(fn (ImportRow $row): string => $row->status, $preview->rows))->toBe(['new', 'new'])
        ->and(array_map(fn (ImportRow $row): ?int => $row->line, $preview->rows))->toBe([1, 2]);
});

it('flags a bad row', function (string $row, string $error): void {
    $preview = $this->import->fromCsv($this->roof, "date,kWh\n{$row}");

    expect($preview->rows)->toHaveCount(1)
        ->and($preview->rows[0]->status)->toBe('error')
        ->and($preview->rows[0]->error)->toBe($error);
})->with([
    ['2026-11-21', 'invalid_format'],
    ['2026-11-21,9.1,7', 'invalid_format'],
    ['2026-11-21,9,1', 'invalid_format'],
    ['2026-11-21,', 'empty_value'],
    ['2026-11-21,,', 'empty_value'],
    ['2026-02-30,1', 'invalid_date'],
    ['21/11/2026,1', 'invalid_date'],
    ['2026-11-21,abc', 'invalid_number'],
    ['2026-11-21,-1', 'negative_value'],
    ['2026-12-05,1', 'future_day'],
    ['2026-11-21,9100', 'exceeds_capacity'],
]);

it('accepts the edge values', function (): void {
    $preview = $this->import->fromCsv($this->roof, "date,kWh\n2026-12-04,0\n2026-11-21,93.6");

    expect(array_map(fn (ImportRow $row): string => $row->status, $preview->rows))->toBe(['new', 'new']);
});

it('rejects a day repeated in the same file', function (): void {
    $preview = $this->import->fromCsv($this->roof, "date,kWh\n2026-11-21,9.1\n2026-11-21,9.2");

    expect($preview->rows[0]->status)->toBe('new')
        ->and($preview->rows[1]->status)->toBe('error')
        ->and($preview->rows[1]->error)->toBe('duplicate_day');
});

it('marks an unchanged day', function (): void {
    $preview = $this->import->fromCsv($this->roof, "date,kWh\n2026-11-23,3.2");

    expect($preview->rows[0]->status)->toBe('unchanged');
});

it('writes new and replaced days only', function (): void {
    $written = $this->import->write($this->roof, $this->import->fromCsv($this->roof, PreviewFixtures::designCsv()));

    $replaced = DB::table('actual_production')->where('roof_id', $this->roof->id)->where('day', '2026-11-23')->first();

    expect($written)->toBe(12)
        ->and(DB::table('actual_production')->count())->toBe(12)
        ->and((float) $replaced->kwh)->toEqualWithDelta(3.0, 0.001)
        ->and($replaced->source)->toBe('csv')
        ->and(DB::table('actual_production')->where('day', '2026-11-27')->exists())->toBeFalse();
});

it('builds a single manual day', function (): void {
    $preview = $this->import->fromDay($this->roof, '2026-12-03', 10.5);

    expect($preview->rows)->toHaveCount(1)
        ->and($preview->rows[0]->status)->toBe('new')
        ->and($preview->rows[0]->line)->toBeNull()
        ->and($preview->rows[0]->input)->toBeNull()
        ->and($preview->source)->toBe('manual');

    $this->import->write($this->roof, $preview);

    expect(DB::table('actual_production')->where('day', '2026-12-03')->value('source'))->toBe('manual');
});

it('checks a manual day like a csv row', function (string $day, float $kwh, string $error): void {
    $row = $this->import->fromDay($this->roof, $day, $kwh)->rows[0];

    expect($row->status)->toBe('error')
        ->and($row->error)->toBe($error);
})->with([
    ['2026-12-05', 1.0, 'future_day'],
    ['2026-12-03', -1.0, 'negative_value'],
    ['2026-12-03', 94.0, 'exceeds_capacity'],
]);
