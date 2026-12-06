<?php

namespace App\Services\Sources\Emapa;

/**
 * Outcome of one run of the eMapa bulk import.
 */
final readonly class EmapaImportReport
{
    /**
     * @param  int  $addresses  address rows written in this run, after the per-file dedup
     * @param  int  $streets  street rows written in this run, after the per-file dedup
     * @param  list<string>  $skipped  "<file name>:<line number> <reason>"
     */
    public function __construct(
        public int $files,
        public int $addresses,
        public int $streets,
        public array $skipped,
    ) {}
}
