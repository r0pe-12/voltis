<?php

namespace App\Contracts;

use App\Models\Calibration;
use App\Models\Roof;

/**
 * The calibration factor of a roof from its measured production.
 */
interface Calibrator
{
    public function calibrate(Roof $roof): ?Calibration;
}
