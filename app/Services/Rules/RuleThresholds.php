<?php

namespace App\Services\Rules;

use App\Exceptions\MissingParameter;
use App\Support\Parameters;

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

    /**
     * The values valid today.
     *
     * @throws MissingParameter when a threshold has no valid row or no value,
     *                          or a discount rate has no valid row
     */
    public static function fromParameters(Parameters $parameters): self
    {
        $required = fn (string $key): float => $parameters->get($key)->value ?? throw new MissingParameter($key);
        $discountRateA = $parameters->get('discount_rate_a');
        $discountRateB = $parameters->get('discount_rate_b');

        return new self(
            simplifiedMaxKw: $required('simplified_max_kw'),
            prosumerMaxKw: $required('prosumer_max_kw'),
            netBillingDiscount: $required('net_billing_discount'),
            cedisDecisionDays: (int) round($required('cedis_decision_days')),
            discountRateA: $discountRateA->value,
            discountRateB: $discountRateB->value,
            discountRatesNeedSource: $discountRateA->needsSource || $discountRateB->needsSource,
        );
    }
}
