<?php

namespace App\Services\Rules;

/**
 * The thresholds and rates the rules compare against, read from parameters.
 * The discount rates may be unknown; `discountRatesNeedSource` is true when
 * either of them still waits for a confirmed source.
 */
final readonly class RuleThresholds
{
    public function __construct(
        public float $simplifiedMaxKw,
        public float $prosumerMaxKw,
        public float $netBillingDiscount,
        public int $cedisDecisionDays,
        public ?float $discountRateA,
        public ?float $discountRateB,
        public bool $discountRatesNeedSource,
    ) {}
}
