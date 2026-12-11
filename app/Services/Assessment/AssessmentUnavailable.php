<?php

namespace App\Services\Assessment;

use App\Exceptions\SourceUnavailable;
use App\Models\Assessment;
use RuntimeException;

/**
 * PVGIS did not answer, so the assessment could not be made. It carries the
 * newest stored assessment of exactly the same input (served with
 * `stale: true`), or null when there is none (503 with T4). The message is
 * the message of the SourceUnavailable behind it.
 */
final class AssessmentUnavailable extends RuntimeException
{
    public function __construct(public readonly ?Assessment $lastKnown, SourceUnavailable $previous)
    {
        parent::__construct($previous->getMessage(), 0, $previous);
    }
}
