<?php

namespace App\Contracts;

use App\Contracts\Data\Recommendation;
use App\Contracts\Data\RuleInput;

/**
 * The rules that size the system and pick the billing regime.
 */
interface ExpertSystem
{
    public function evaluate(RuleInput $in): Recommendation;
}
