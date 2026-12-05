<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Thrown by the empty service implementations of phase A until the stream
 * that owns the service fills in its body.
 */
class NotImplemented extends RuntimeException
{
    public function __construct(public readonly string $what)
    {
        parent::__construct("{$what} is not implemented yet.");
    }
}
