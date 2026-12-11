<?php

namespace App\Services\SavedRoofs;

use RuntimeException;

/**
 * An assessment that cannot become a roof (no usable outline, inputs or
 * columns outside what a roof accepts). The reason is English, for the log.
 */
final class UnsavableAssessment extends RuntimeException
{
    public function __construct(public readonly string $reason)
    {
        parent::__construct($reason);
    }
}
