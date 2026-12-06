<?php

namespace App\Services\Rules;

use App\Services\Rules\Definitions\ConnectionLimitRule;
use App\Services\Rules\Definitions\DiscountRule;
use App\Services\Rules\Definitions\NetBillingRule;
use App\Services\Rules\Definitions\NetMeteringRule;
use App\Services\Rules\Definitions\OrientationRule;
use App\Services\Rules\Definitions\PackConnectionRule;
use App\Services\Rules\Definitions\RoofLimitRule;
use App\Services\Rules\Definitions\SharedActionRule;
use App\Services\Rules\Definitions\SharedProsumerRule;
use App\Services\Rules\Definitions\SimplifiedPackRule;
use App\Services\Rules\Definitions\SinglePhaseRule;
use App\Services\Rules\Definitions\TargetPowerRule;
use App\Services\Rules\Engine\Rule;

/**
 * The rules of the expert system, R1 to R12 in that order; the order is the
 * agenda's priority and the order of the results.
 */
final class RuleSet
{
    /**
     * @return list<Rule>
     */
    public static function all(): array
    {
        return [
            new TargetPowerRule,
            new RoofLimitRule,
            new ConnectionLimitRule,
            new NetMeteringRule,
            new NetBillingRule,
            new OrientationRule,
            new SharedProsumerRule,
            new DiscountRule,
            new PackConnectionRule,
            new SimplifiedPackRule,
            new SinglePhaseRule,
            new SharedActionRule,
        ];
    }
}
