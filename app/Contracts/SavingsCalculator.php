<?php

namespace App\Contracts;

use App\Contracts\Data\Economics;
use App\Contracts\Data\EconomicsInput;

/**
 * Investment, yearly savings and payback of a system.
 */
interface SavingsCalculator
{
    public function calculate(EconomicsInput $in): Economics;
}
