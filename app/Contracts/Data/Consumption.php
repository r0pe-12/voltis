<?php

namespace App\Contracts\Data;

/**
 * The consumption as the user entered it.
 */
final readonly class Consumption
{
    /**
     * @param  string  $kind  kwh_year, bill_monthly_eur or kwh_monthly
     * @param  list<float>|null  $values  the 12 monthly values of kwh_monthly
     */
    public function __construct(
        public string $kind,
        public ?float $value,
        public ?array $values,
    ) {}
}
