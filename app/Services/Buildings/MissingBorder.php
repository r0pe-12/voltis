<?php

namespace App\Services\Buildings;

use RuntimeException;

/**
 * Thrown when the montenegro_border table is empty: without the border the
 * import cannot tell which buildings of the import box lie in Montenegro.
 */
class MissingBorder extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('The montenegro_border table is empty; seed it before loading buildings.');
    }
}
