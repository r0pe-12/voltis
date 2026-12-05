<?php

namespace App\Services\Economics;

use App\Contracts\Data\Economics;
use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the economics stream implements it.
 */
class NetMeteringSavingsCalculator implements SavingsCalculator
{
    public function calculate(EconomicsInput $in): Economics
    {
        throw new NotImplemented(__METHOD__);
    }
}
