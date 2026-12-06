<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;
use App\Support\Aspect;

/**
 * R6: a roof facing more than 90° away from south produces much less. Pure
 * east and west (±90°) are still acceptable. When this rule fires,
 * pvgis-assess offers the east and west variants.
 */
final class OrientationRule implements Rule
{
    public function id(): string
    {
        return 'R6';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Strana krova je nepovoljna';
    }

    public function basis(): string
    {
        return 'naše pravilo';
    }

    public function requires(): array
    {
        return [Fact::AspectDeg];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $aspect = (float) $memory->get(Fact::AspectDeg);
        $angleText = RuleFormat::number(abs($aspect), 1);

        if (abs($aspect) > 90.0) {
            $directionText = Aspect::label($aspect);

            return new RuleOutcome(
                true,
                "Voda gleda {$angleText}° od juga, na {$directionText}: proizvodnja je znatno manja. Uporedi istočnu i zapadnu varijantu.",
                warnings: ["Krov gleda na {$directionText} ({$angleText}° od juga): godišnje proizvodi znatno manje nego krov okrenut jugu."],
            );
        }

        return new RuleOutcome(false, "Ne važi: voda gleda {$angleText}° od juga (do 90°).");
    }
}
