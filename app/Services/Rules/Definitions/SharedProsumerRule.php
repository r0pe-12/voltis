<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

/**
 * R7: an apartment building can act as a shared prosumer.
 */
final class SharedProsumerRule implements Rule
{
    public function id(): string
    {
        return 'R7';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Zajednički kupac-proizvođač';
    }

    public function basis(): string
    {
        return 'čl. 71';
    }

    public function requires(): array
    {
        return [Fact::BuildingType];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        if ($memory->get(Fact::BuildingType) === 'apartment_building') {
            return new RuleOutcome(
                true,
                'Stambena zgrada sa više stanova može da nastupi kao zajednički kupac-proizvođač.',
                [Fact::SharedBuilding->value => true],
            );
        }

        return new RuleOutcome(
            false,
            'Ne važi: objekat nije stambena zgrada sa više stanova.',
            [Fact::SharedBuilding->value => false],
        );
    }
}
