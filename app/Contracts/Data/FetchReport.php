<?php

namespace App\Contracts\Data;

use Carbon\CarbonImmutable;

/**
 * What one run of the hourly series fetch did.
 */
final readonly class FetchReport
{
    /**
     * @param  array<string, list<'forecast'|'satellite'>>  $failedCells  grid cell ⇒ the layers that failed
     */
    public function __construct(
        public int $cells,
        public int $roofs,
        public int $hoursWritten,
        public array $failedCells,
        public CarbonImmutable $finishedAt,
    ) {}
}
