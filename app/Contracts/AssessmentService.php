<?php

namespace App\Contracts;

use App\Contracts\Data\AssessInput;
use App\Models\Assessment;

/**
 * The PVGIS-based assessment of a roof.
 */
interface AssessmentService
{
    public function assess(AssessInput $in): Assessment;

    /**
     * Refreshes the assessments older than 30 days.
     *
     * @return int how many were refreshed
     */
    public function refreshStale(): int;
}
