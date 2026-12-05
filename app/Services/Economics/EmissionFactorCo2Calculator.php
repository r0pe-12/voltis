<?php

namespace App\Services\Economics;

use App\Contracts\Co2Calculator;
use App\Contracts\Data\Co2Result;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the economics stream implements it.
 */
class EmissionFactorCo2Calculator implements Co2Calculator
{
    public function calculate(float $kwhYear): Co2Result
    {
        throw new NotImplemented(__METHOD__);
    }
}
