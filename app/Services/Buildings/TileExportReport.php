<?php

namespace App\Services\Buildings;

/**
 * Outcome of one building tile export: buildings written to the GeoJSONSeq
 * file, how many of them got a potential and how many have a known height
 * (a height or a floor count), and the grid cells left without a PVGIS
 * optimum, whose buildings have no potential.
 */
final readonly class TileExportReport
{
    /**
     * @param  list<string>  $failedCells  grid cell names, in the order they were first needed
     */
    public function __construct(
        public int $buildings,
        public int $withPotential,
        public int $withKnownHeight,
        public array $failedCells,
    ) {}
}
