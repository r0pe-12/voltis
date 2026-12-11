<?php

namespace App\Services\Buildings;

use App\Contracts\PvgisClient;
use App\Exceptions\NotImplemented;
use App\Exceptions\SourceUnavailable;
use App\Models\GridCell as GridCellRecord;
use App\Support\GridCell;

/**
 * The PVGIS optimum specific yield (kWh/kWp a year) of weather grid cells,
 * for the indicative potential of the building tiles. An optimum stored in
 * grid_cells is used as is; otherwise PVGIS is asked at the cell centre and
 * its answer is stored.
 *
 * One instance serves one export run over thousands of cells, so it
 * remembers every answer (failures included) and stops asking PVGIS for the
 * rest of its life once PVGIS is not implemented yet or has been unavailable
 * three times in a row; optimums already in grid_cells are still used then.
 */
class CellOptimums
{
    private const UNAVAILABLE_IN_A_ROW_LIMIT = 3;

    /**
     * Every answer given so far, by cell; null when the cell has no optimum.
     *
     * @var array<string, float|null>
     */
    private array $optimums = [];

    /**
     * @var list<string>
     */
    private array $failedCells = [];

    private int $unavailableInARow = 0;

    private bool $stoppedAskingPvgis = false;

    public function __construct(private PvgisClient $pvgis) {}

    /**
     * The optimum specific yield of the cell; null when it is not stored and
     * PVGIS could not give it.
     */
    public function forCell(string $cell): ?float
    {
        if (! array_key_exists($cell, $this->optimums)) {
            $this->optimums[$cell] = $this->stored($cell) ?? $this->fromPvgis($cell);
        }

        return $this->optimums[$cell];
    }

    /**
     * Cells left without an optimum, in the order they were first asked for.
     * A cell appears once, because forCell() asks for every cell only once.
     *
     * @return list<string>
     */
    public function failedCells(): array
    {
        return $this->failedCells;
    }

    private function stored(string $cell): ?float
    {
        $optimum = GridCellRecord::query()->whereKey($cell)->value('optimal_specific_yield');

        return $optimum === null ? null : (float) $optimum;
    }

    private function fromPvgis(string $cell): ?float
    {
        // Validated first, so an invalid cell name throws whether or not
        // PVGIS is still being asked.
        $center = GridCell::center($cell);

        if ($this->stoppedAskingPvgis) {
            return $this->failed($cell);
        }

        try {
            $angles = $this->pvgis->optimalAngles($center['lat'], $center['lng']);
        } catch (NotImplemented) {
            $this->stoppedAskingPvgis = true;

            return $this->failed($cell);
        } catch (SourceUnavailable) {
            $this->unavailableInARow++;
            $this->stoppedAskingPvgis = $this->unavailableInARow >= self::UNAVAILABLE_IN_A_ROW_LIMIT;

            return $this->failed($cell);
        }

        $this->unavailableInARow = 0;

        GridCellRecord::query()->upsert([[
            'cell' => $cell,
            'lat' => $center['lat'],
            'lng' => $center['lng'],
            'optimal_specific_yield' => $angles->specificYield,
            'fetched_at' => now(),
        ]], ['cell'], ['lat', 'lng', 'optimal_specific_yield', 'fetched_at']);

        return $angles->specificYield;
    }

    private function failed(string $cell): null
    {
        $this->failedCells[] = $cell;

        return null;
    }
}
