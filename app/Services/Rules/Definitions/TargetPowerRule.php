<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R1: the target power is the one that produces the annual consumption.
 */
final class TargetPowerRule implements Rule
{
    public function id(): string
    {
        return 'R1';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Snaga prati godišnju potrošnju';
    }

    public function basis(): string
    {
        return 'naše zaključivanje iz čl. 68';
    }

    public function requires(): array
    {
        return [Fact::ConsumptionKwh, Fact::SpecificYield];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $consumption = (float) $memory->get(Fact::ConsumptionKwh);
        $yield = (float) $memory->get(Fact::SpecificYield);
        $target = $consumption / $yield;

        $kwh = RuleFormat::number($consumption);
        $perKwp = RuleFormat::number($yield);
        $targetText = RuleFormat::number($target, 1);

        return new RuleOutcome(
            true,
            "{$kwh} kWh ÷ {$perKwp} kWh po kWp ≈ {$targetText} kWp.",
            [Fact::TargetKwp->value => $target],
        );
    }
}
