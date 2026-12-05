<?php

namespace App\Contracts;

use App\Contracts\Data\Consumption;

/**
 * Turns the consumption the user entered into kWh a year.
 */
interface ConsumptionConverter
{
    /**
     * Null while a tariff the conversion needs has no value.
     *
     * @param  float  $connectionKw  picks the step of the fixed monthly fee
     */
    public function toAnnualKwh(Consumption $c, float $connectionKw): ?float;
}
