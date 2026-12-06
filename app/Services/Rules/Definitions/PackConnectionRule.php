<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R9: the document pack is made only for a power within the connection
 * (čl. 62 st. 1). The power is compared with the exact connection, never a
 * rounded one: R3 caps at the largest 0.1 kW step that is not above the
 * connection (3.68 → 3.6), so its power always passes, and a chosen power
 * above the connection never does.
 */
final class PackConnectionRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

    /**
     * The connection is shown to 0.01 kW, the precision of a real connection
     * (phases × A × 0,23 kW), so a 3,68 kW connection never reads as
     * "Snaga (3,7 kW) prelazi priključnu snagu (3,7 kW)".
     */
    private const int CONNECTION_PRECISION = 2;

    public function id(): string
    {
        return 'R9';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Snaga u granicama priključka';
    }

    public function basis(): string
    {
        return 'čl. 62 st. 1';
    }

    public function requires(): array
    {
        return [Fact::FinalKwp, Fact::ConnectionKw];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $kwp = $memory->get(Fact::FinalKwp);

        if ($kwp === null) {
            return new RuleOutcome(
                false,
                'Ne važi: nema preporučene snage.',
                [Fact::ConnectionOk->value => false],
            );
        }

        $kwp = (float) $kwp;
        $connection = (float) $memory->get(Fact::ConnectionKw);
        $powerText = RuleFormat::number($kwp, self::PRECISION);
        $connectionText = RuleFormat::number($connection, self::CONNECTION_PRECISION);

        if ($kwp <= $connection) {
            return new RuleOutcome(
                true,
                "{$powerText} kW ne prelazi priključnu snagu ({$connectionText} kW).",
                [Fact::ConnectionOk->value => true],
            );
        }

        return new RuleOutcome(
            false,
            "{$powerText} kW prelazi priključnu snagu ({$connectionText} kW), pa se paket dokumenata ne pravi.",
            [Fact::ConnectionOk->value => false],
            ["Snaga ({$powerText} kW) prelazi priključnu snagu ({$connectionText} kW): paket dokumenata se ne pravi."],
        );
    }
}
