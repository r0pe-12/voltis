<?php

namespace App\Services\Monitoring;

use App\Contracts\Calibrator;
use App\Exceptions\NotImplemented;
use App\Models\Calibration;
use App\Models\Roof;

/**
 * Placeholder of phase A; the monitoring-api stream implements it.
 */
class RatioCalibrator implements Calibrator
{
    public function calibrate(Roof $roof): ?Calibration
    {
        throw new NotImplemented(__METHOD__);
    }
}
