<?php

namespace App\Services\Buildings;

/**
 * Outcome of one Overture load: buildings written to `buildings` (inserted or
 * updated), valid buildings left out because they do not intersect the
 * Montenegro border, and the lines that were skipped.
 */
final readonly class BuildingLoadReport
{
    /**
     * @param  list<string>  $skipped  one "<file name>:<line number> <reason>" per skipped line, in line order
     */
    public function __construct(
        public int $loaded,
        public int $outsideBorder,
        public array $skipped,
    ) {}
}
