<?php

namespace App\Contracts\Data;

/**
 * What the expert system recommends.
 */
final readonly class Recommendation
{
    /**
     * @param  string  $regime  net_metering, net_billing or out_of_scope
     * @param  list<RuleResult>  $rules
     * @param  list<string>  $warnings
     */
    public function __construct(
        public ?float $kwp,
        public string $regime,
        public bool $packEligible,
        public array $rules,
        public array $warnings,
    ) {}
}
