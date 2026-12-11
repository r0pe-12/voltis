<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R10: the simplified procedure in Montenegro is what makes the document
 * pack possible; above the threshold the regular procedure has no pack.
 */
final class SimplifiedPackRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

    public function id(): string
    {
        return 'R10';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Možeš dobiti paket dokumenata';
    }

    public function basis(): string
    {
        return 'čl. 62 st. 4; 153-DEV t. 2';
    }

    public function requires(): array
    {
        return [Fact::SimplifiedProcedure, Fact::InMontenegro, Fact::FinalKwp];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $simplifiedText = RuleFormat::number($thresholds->simplifiedMaxKw, self::PRECISION);

        if ($memory->get(Fact::SimplifiedProcedure) === true) {
            return new RuleOutcome(
                true,
                "Snaga je do {$simplifiedText} kW i objekat je u Crnoj Gori.",
                [Fact::PackOffered->value => true],
            );
        }

        if ($memory->get(Fact::FinalKwp) === null) {
            return new RuleOutcome(
                false,
                'Ne važi: nema preporučene snage.',
                [Fact::PackOffered->value => false],
            );
        }

        if ($memory->get(Fact::InMontenegro) !== true) {
            return new RuleOutcome(
                false,
                'Ne važi: objekat nije u Crnoj Gori.',
                [Fact::PackOffered->value => false],
            );
        }

        return new RuleOutcome(
            false,
            "Ne važi: preko {$simplifiedText} kW ide redovni postupak kod CEDIS-a, bez paketa.",
            [Fact::PackOffered->value => false],
        );
    }
}
