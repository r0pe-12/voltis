<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

/**
 * R11: a single-phase connection has an "equivalent power" limit that only
 * CEDIS can confirm.
 */
final class SinglePhaseRule implements Rule
{
    public function id(): string
    {
        return 'R11';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Monofazni priključak';
    }

    public function basis(): string
    {
        return 'čl. 62 st. 4';
    }

    public function requires(): array
    {
        return [Fact::Phases];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        if ((int) $memory->get(Fact::Phases) === 1) {
            return new RuleOutcome(
                true,
                'Za priključak koji nije trofazni granica je „ekvivalentna snaga“ — provjeri sa CEDIS-om.',
                warnings: ['Monofazni priključak: granicu snage provjeri sa CEDIS-om („ekvivalentna snaga“).'],
            );
        }

        return new RuleOutcome(false, 'Ne važi: priključak je trofazni.');
    }
}
