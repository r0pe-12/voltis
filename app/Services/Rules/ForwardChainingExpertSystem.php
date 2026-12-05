<?php

namespace App\Services\Rules;

use App\Contracts\Data\Recommendation;
use App\Contracts\Data\RuleInput;
use App\Contracts\ExpertSystem;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the rules stream implements it.
 */
class ForwardChainingExpertSystem implements ExpertSystem
{
    public function evaluate(RuleInput $in): Recommendation
    {
        throw new NotImplemented(__METHOD__);
    }
}
