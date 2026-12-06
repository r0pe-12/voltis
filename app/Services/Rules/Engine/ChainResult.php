<?php

namespace App\Services\Rules\Engine;

use App\Contracts\Data\RuleResult;

/**
 * The outcome of one forward chaining run.
 */
final readonly class ChainResult
{
    /**
     * @param  list<RuleResult>  $results  one per rule, in the order of the rules given
     * @param  list<string>  $firingOrder  rule ids in the order they were evaluated
     * @param  list<string>  $warnings  in the order the rules were evaluated
     */
    public function __construct(
        public array $results,
        public array $firingOrder,
        public array $warnings,
        public WorkingMemory $memory,
    ) {}
}
