<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R2: the roof caps the target power. A power the user chose is kept as it
 * is, and an unknown roof maximum leaves the target unchecked.
 */
final class RoofLimitRule implements Rule
{
    public function id(): string
    {
        return 'R2';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Krov ograničava snagu';
    }

    public function basis(): string
    {
        return 'geometrija';
    }

    public function requires(): array
    {
        return [Fact::TargetKwp, Fact::MaxRoofKwp, Fact::KwpOverride];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $target = (float) $memory->get(Fact::TargetKwp);
        $roof = $memory->get(Fact::MaxRoofKwp);
        $override = $memory->get(Fact::KwpOverride);

        if ($override !== null) {
            $chosen = (float) $override;
            $chosenText = RuleFormat::number($chosen, 1);

            return new RuleOutcome(
                false,
                "Ne važi: snagu si izabrao sam ({$chosenText} kWp).",
                [Fact::KwpAfterRoof->value => $chosen],
            );
        }

        if ($roof === null) {
            return new RuleOutcome(
                null,
                'Još ne možemo provjeriti: najveća snaga krova zavisi od dva parametra koja tim nije potvrdio.',
                [Fact::KwpAfterRoof->value => $target],
            );
        }

        $roof = (float) $roof;
        $targetText = RuleFormat::number($target, 1);
        $roofText = RuleFormat::number($roof, 1);

        if ($target > $roof) {
            return new RuleOutcome(
                true,
                "Krov prima najviše {$roofText} kWp, manje od ciljnih {$targetText} kWp, pa je snaga {$roofText} kWp.",
                [Fact::KwpAfterRoof->value => $roof],
            );
        }

        return new RuleOutcome(
            false,
            "Ne važi: krov prima do {$roofText} kWp, a ciljna snaga je {$targetText} kWp.",
            [Fact::KwpAfterRoof->value => $target],
        );
    }
}
