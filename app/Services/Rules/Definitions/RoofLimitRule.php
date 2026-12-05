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
            $o = RuleFormat::number($chosen, 1);

            return new RuleOutcome(
                false,
                "Ne važi: snagu si izabrao sam ({$o} kWp).",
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
        $t = RuleFormat::number($target, 1);
        $m = RuleFormat::number($roof, 1);

        if ($target > $roof) {
            return new RuleOutcome(
                true,
                "Krov prima najviše {$m} kWp, manje od ciljnih {$t} kWp, pa je snaga {$m} kWp.",
                [Fact::KwpAfterRoof->value => $roof],
            );
        }

        return new RuleOutcome(
            false,
            "Ne važi: krov prima do {$m} kWp, a ciljna snaga je {$t} kWp.",
            [Fact::KwpAfterRoof->value => $target],
        );
    }
}
