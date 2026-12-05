<?php

namespace App\Services\Assessment;

use App\Contracts\AssessmentService;
use App\Contracts\Data\AssessInput;
use App\Exceptions\NotImplemented;
use App\Models\Assessment;

/**
 * Placeholder of phase A; the pvgis-assess stream implements it.
 */
class PvgisAssessmentService implements AssessmentService
{
    public function assess(AssessInput $in): Assessment
    {
        throw new NotImplemented(__METHOD__);
    }

    public function refreshStale(): int
    {
        throw new NotImplemented(__METHOD__);
    }
}
