<?php

namespace App\Services\Economics;

use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\Consumption;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the economics stream implements it.
 */
class TariffConsumptionConverter implements ConsumptionConverter
{
    public function toAnnualKwh(Consumption $c, float $connectionKw): ?float
    {
        throw new NotImplemented(__METHOD__);
    }
}
