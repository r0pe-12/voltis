<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R5: a system in Montenegro above the simplified threshold gets net
 * billing up to the prosumer maximum; above it the system is out of
 * Voltis' scope.
 */
final class NetBillingRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

    public function id(): string
    {
        return 'R5';
    }

    public function title(RuleThresholds $thresholds): string
    {
        $simplifiedText = RuleFormat::number($thresholds->simplifiedMaxKw, self::PRECISION);
        $prosumerText = RuleFormat::number($thresholds->prosumerMaxKw, self::PRECISION);

        return "Od {$simplifiedText} do {$prosumerText} kW: neto obračun";
    }

    public function basis(): string
    {
        return 'čl. 69';
    }

    public function requires(): array
    {
        return [Fact::FinalKwp, Fact::SimplifiedProcedure, Fact::InMontenegro];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $kwp = $memory->get(Fact::FinalKwp);

        if ($kwp === null) {
            return new RuleOutcome(false, 'Ne važi: nema preporučene snage.');
        }

        if ($memory->get(Fact::InMontenegro) !== true) {
            return new RuleOutcome(false, 'Ne važi: objekat nije u Crnoj Gori.');
        }

        $powerText = RuleFormat::number((float) $kwp, self::PRECISION);

        if ($memory->get(Fact::SimplifiedProcedure) === true) {
            $simplifiedText = RuleFormat::number($thresholds->simplifiedMaxKw, self::PRECISION);

            return new RuleOutcome(false, "Ne važi: {$powerText} kW je do {$simplifiedText} kW.");
        }

        if ((float) $kwp <= $thresholds->prosumerMaxKw) {
            $discountText = RuleFormat::percent($thresholds->netBillingDiscount);

            return new RuleOutcome(
                true,
                "Višak struje se obračunava po cijeni umanjenoj za {$discountText}; ide redovni postupak kod CEDIS-a.",
                [Fact::Regime->value => 'net_billing'],
            );
        }

        $prosumerText = RuleFormat::number($thresholds->prosumerMaxKw, self::PRECISION);

        return new RuleOutcome(
            false,
            "Ne važi: {$powerText} kW je preko {$prosumerText} kW, van obima Voltisa.",
            [Fact::Regime->value => 'out_of_scope'],
            ["Sistem od {$powerText} kW je preko {$prosumerText} kW i van obima Voltisa."],
        );
    }
}
