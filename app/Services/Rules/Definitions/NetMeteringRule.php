<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R4: a system in Montenegro up to the simplified threshold gets the
 * simplified procedure and net metering. Every case asserts whether the
 * simplified procedure applies, so R5 and R10 can always run.
 */
final class NetMeteringRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

    public function id(): string
    {
        return 'R4';
    }

    public function title(RuleThresholds $thresholds): string
    {
        $simplifiedText = RuleFormat::number($thresholds->simplifiedMaxKw, self::PRECISION);

        return "Do {$simplifiedText} kW: neto mjerenje";
    }

    public function basis(): string
    {
        return 'čl. 62, 64, 66, 68';
    }

    public function requires(): array
    {
        return [Fact::FinalKwp, Fact::InMontenegro];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $kwp = $memory->get(Fact::FinalKwp);

        if ($kwp === null) {
            return new RuleOutcome(
                false,
                'Ne važi: nema preporučene snage.',
                [Fact::SimplifiedProcedure->value => false],
            );
        }

        if ($memory->get(Fact::InMontenegro) !== true) {
            return new RuleOutcome(
                false,
                'Ne važi: objekat nije u Crnoj Gori, pa crnogorska pravila za kupce-proizvođače ne važe.',
                [Fact::SimplifiedProcedure->value => false],
                ['Objekat nije u Crnoj Gori: Voltis računa po crnogorskim propisima, pa za ovaj objekat nema režima ni paketa.'],
            );
        }

        $kwp = (float) $kwp;

        if ($kwp <= $thresholds->simplifiedMaxKw) {
            $daysText = RuleFormat::number($thresholds->cedisDecisionDays);

            return new RuleOutcome(
                true,
                "Pojednostavljeni postupak; CEDIS odlučuje u roku od {$daysText} dana.",
                [
                    Fact::SimplifiedProcedure->value => true,
                    Fact::Regime->value => 'net_metering',
                ],
            );
        }

        $powerText = RuleFormat::number($kwp, self::PRECISION);
        $simplifiedText = RuleFormat::number($thresholds->simplifiedMaxKw, self::PRECISION);

        return new RuleOutcome(
            false,
            "Ne važi: {$powerText} kW je više od {$simplifiedText} kW.",
            [Fact::SimplifiedProcedure->value => false],
        );
    }
}
