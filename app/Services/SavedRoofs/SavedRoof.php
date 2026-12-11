<?php

namespace App\Services\SavedRoofs;

use App\Models\Roof;

/**
 * The roof an assessment was saved as; `created` is false when the user had
 * already saved the same assessment.
 */
final readonly class SavedRoof
{
    public function __construct(
        public Roof $roof,
        public bool $created,
    ) {}
}
