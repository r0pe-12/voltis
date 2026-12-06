<?php

use App\Contracts\Data\OptimalAngles;
use App\Contracts\PvgisClient;
use App\Exceptions\NotImplemented;
use App\Exceptions\SourceUnavailable;
use App\Models\GridCell;
use App\Services\Buildings\CellOptimums;
use Carbon\CarbonImmutable;

beforeEach(function (): void {
    $this->pvgis = $this->mock(PvgisClient::class);
});

it('asks PVGIS once per cell and stores the optimum', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-06 10:00:00', 'UTC'));
    $this->pvgis->shouldReceive('optimalAngles')->once()->with(42.4375, 19.2875)->andReturn(new OptimalAngles(37.0, -2.0, 1411.0));
    $optimums = app(CellOptimums::class);

    $first = $optimums->forCell('42.4375_19.2875');
    $second = $optimums->forCell('42.4375_19.2875');
    $fromNewInstance = app(CellOptimums::class);

    expect($first)->toBe(1411.0)
        ->and($second)->toBe(1411.0)
        ->and($fromNewInstance)->not->toBe($optimums)
        ->and($fromNewInstance->forCell('42.4375_19.2875'))->toEqualWithDelta(1411.0, 0.01)
        ->and($optimums->failedCells())->toBe([]);
    $record = GridCell::query()->findOrFail('42.4375_19.2875');
    expect((float) $record->lat)->toBe(42.4375)
        ->and((float) $record->lng)->toBe(19.2875)
        ->and((float) $record->optimal_specific_yield)->toEqualWithDelta(1411, 0.01)
        ->and($record->fetched_at?->toDateTimeString())->toBe('2026-12-06 10:00:00');
});

it('uses a stored optimum without calling PVGIS', function (): void {
    GridCell::factory()->create(['cell' => '42.4375_19.2875', 'lat' => 42.4375, 'lng' => 19.2875, 'optimal_specific_yield' => 1390]);
    $this->pvgis->shouldNotReceive('optimalAngles');

    $optimum = app(CellOptimums::class)->forCell('42.4375_19.2875');

    expect($optimum)->toEqualWithDelta(1390.0, 0.01);
});

it('asks PVGIS when the stored optimum is null', function (): void {
    GridCell::factory()->create(['cell' => '42.4375_19.2875', 'lat' => 42.4375, 'lng' => 19.2875, 'optimal_specific_yield' => null, 'fetched_at' => null]);
    $this->pvgis->shouldReceive('optimalAngles')->once()->with(42.4375, 19.2875)->andReturn(new OptimalAngles(37.0, -2.0, 1411.0));

    $optimum = app(CellOptimums::class)->forCell('42.4375_19.2875');

    expect($optimum)->toBe(1411.0);
    $record = GridCell::query()->findOrFail('42.4375_19.2875');
    expect((float) $record->optimal_specific_yield)->toEqualWithDelta(1411, 0.01)
        ->and($record->fetched_at)->not->toBeNull();
    $this->assertDatabaseCount('grid_cells', 1);
});

it('leaves the cell without an optimum when PVGIS is not there', function (RuntimeException $failure): void {
    $this->pvgis->shouldReceive('optimalAngles')->once()->with(42.4375, 19.2875)->andThrow($failure);
    $optimums = app(CellOptimums::class);

    $first = $optimums->forCell('42.4375_19.2875');
    $second = $optimums->forCell('42.4375_19.2875');

    expect($first)->toBeNull()
        ->and($second)->toBeNull()
        ->and($optimums->failedCells())->toBe(['42.4375_19.2875']);
    $this->assertDatabaseEmpty('grid_cells');
})->with([
    'PVGIS times out' => [new SourceUnavailable('pvgis', 'timeout')],
    'PvgisClient is not implemented yet' => [new NotImplemented('PvgisClient::optimalAngles')],
]);

it('stops asking PVGIS once it is not implemented', function (): void {
    $this->pvgis->shouldReceive('optimalAngles')->once()->with(42.4375, 19.2875)->andThrow(new NotImplemented('PvgisClient::optimalAngles'));
    $optimums = app(CellOptimums::class);

    $first = $optimums->forCell('42.4375_19.2875');
    $second = $optimums->forCell('42.4625_19.2875');

    expect($first)->toBeNull()
        ->and($second)->toBeNull()
        ->and($optimums->failedCells())->toBe(['42.4375_19.2875', '42.4625_19.2875']);
    $this->assertDatabaseEmpty('grid_cells');
});

it('rejects an invalid cell name even after it stopped asking PVGIS', function (): void {
    $this->pvgis->shouldReceive('optimalAngles')->once()->with(42.4375, 19.2875)->andThrow(new NotImplemented('PvgisClient::optimalAngles'));
    $optimums = app(CellOptimums::class);
    $optimums->forCell('42.4375_19.2875');

    expect(fn (): ?float => $optimums->forCell('not-a-cell'))->toThrow(InvalidArgumentException::class)
        ->and($optimums->failedCells())->toBe(['42.4375_19.2875']);
});

it('stops asking PVGIS after three timeouts in a row', function (): void {
    GridCell::factory()->create(['cell' => '42.5125_19.2875', 'lat' => 42.5125, 'lng' => 19.2875, 'optimal_specific_yield' => 1390]);
    $this->pvgis->shouldReceive('optimalAngles')->times(3)->andThrow(new SourceUnavailable('pvgis', 'timeout'));
    $optimums = app(CellOptimums::class);

    $answers = array_map($optimums->forCell(...), ['42.4375_19.2875', '42.4625_19.2875', '42.4875_19.2875', '42.4125_19.2875']);
    $stored = $optimums->forCell('42.5125_19.2875');

    expect($answers)->toBe([null, null, null, null])
        ->and($stored)->toEqualWithDelta(1390.0, 0.01)
        ->and($optimums->failedCells())->toBe(['42.4375_19.2875', '42.4625_19.2875', '42.4875_19.2875', '42.4125_19.2875']);
    $this->assertDatabaseCount('grid_cells', 1);
});

it('resets the timeout count after a success', function (): void {
    $calls = 0;
    $this->pvgis->shouldReceive('optimalAngles')->times(6)->andReturnUsing(function () use (&$calls): OptimalAngles {
        $calls++;

        return $calls % 3 === 0 ? new OptimalAngles(37.0, -2.0, 1411.0) : throw new SourceUnavailable('pvgis', 'timeout');
    });
    $optimums = app(CellOptimums::class);

    $answers = array_map($optimums->forCell(...), ['42.4125_19.2875', '42.4375_19.2875', '42.4625_19.2875', '42.4875_19.2875', '42.5125_19.2875', '42.5375_19.2875']);

    expect($answers)->toBe([null, null, 1411.0, null, null, 1411.0])
        ->and($optimums->failedCells())->toBe(['42.4125_19.2875', '42.4375_19.2875', '42.4875_19.2875', '42.5125_19.2875']);
    $this->assertDatabaseCount('grid_cells', 2);
});
