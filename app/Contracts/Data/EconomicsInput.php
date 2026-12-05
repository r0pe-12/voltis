<?php

namespace App\Contracts\Data;

/**
 * The input of the savings calculation.
 */
final readonly class EconomicsInput
{
    /**
     * @param  list<float>  $kwhMonth  12 monthly yields, January first
     * @param  list<float>|null  $consumptionKwhMonth  the 12 monthly consumptions when the user entered them (`consumption.kind = kwh_monthly`), otherwise null and the savings take `annualConsumptionKwh / 12`
     */
    public function __construct(
        public float $kwp,
        public float $kwhYear,
        public array $kwhMonth,
        public float $annualConsumptionKwh,
        public bool $hasDiscount,
        public ?float $pricePerKwpOverride,
        public ?array $consumptionKwhMonth = null,
    ) {}
}
