<?php

namespace App\Services\Rules\Engine;

/**
 * What one evaluation of a rule found; `fired` is null when the rule could
 * not be checked.
 */
final readonly class RuleOutcome
{
    /**
     * @param  array<string, mixed>  $facts  derived facts keyed by Fact value
     * @param  list<string>  $warnings
     */
    public function __construct(
        public ?bool $fired,
        public string $explanation,
        public array $facts = [],
        public array $warnings = [],
    ) {}
}
