<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Thrown when the parameters table has no row for a key that is valid on the
 * requested date. A parameter whose value is null is not missing: it returns
 * null and the UI shows it as unconfirmed.
 */
class MissingParameter extends RuntimeException
{
    public function __construct(public readonly string $key)
    {
        parent::__construct("Parameter [{$key}] has no valid row.");
    }
}
