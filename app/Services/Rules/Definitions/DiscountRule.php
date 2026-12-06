<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R8: with an EPCG discount the savings use the discounted price. The text
 * names both rates when they are known and marks them while they wait for a
 * confirmed source.
 */
final class DiscountRule implements Rule
{
    public function id(): string
    {
        return 'R8';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Popust na struju';
    }

    public function basis(): string
    {
        return 'EPCG popusti';
    }

    public function requires(): array
    {
        return [Fact::HasDiscount];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        if ($memory->get(Fact::HasDiscount) !== true) {
            return new RuleOutcome(
                false,
                'Ne važi: nemaš popust na struju.',
                [Fact::DiscountedTariff->value => false],
            );
        }

        if ($thresholds->discountRateA === null || $thresholds->discountRateB === null) {
            return new RuleOutcome(
                true,
                'Ušteda se računa po cijeni sa popustom EPCG (procenat čeka potvrdu).',
                [Fact::DiscountedTariff->value => true],
            );
        }

        $rateAText = RuleFormat::percent($thresholds->discountRateA);
        $rateBText = RuleFormat::percent($thresholds->discountRateB);
        $unconfirmed = $thresholds->discountRatesNeedSource ? ', nepotvrđeno' : '';

        return new RuleOutcome(
            true,
            "Ušteda se računa po cijeni sa popustom EPCG ({$rateAText} ili {$rateBText}{$unconfirmed}).",
            [Fact::DiscountedTariff->value => true],
        );
    }
}
