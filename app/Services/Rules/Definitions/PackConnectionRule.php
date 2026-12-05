<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R9: the document pack is made only for a power within the connection.
 * The power is compared with the connection as shown, rounded to 0.1 kW,
 * because R3 caps the power at that rounded value, which can exceed the
 * raw connection (3.68 → 3.7).
 */
final class PackConnectionRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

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
        $connection = round((float) $memory->get(Fact::ConnectionKw), self::PRECISION);
        $k = RuleFormat::number($kwp, self::PRECISION);
        $c = RuleFormat::number($connection, self::PRECISION);

        if ($kwp <= $connection) {
            return new RuleOutcome(
                true,
                "{$k} kW ne prelazi priključnu snagu ({$c} kW).",
                [Fact::ConnectionOk->value => true],
            );
        }

        return new RuleOutcome(
            false,
            "{$k} kW prelazi priključnu snagu ({$c} kW), pa se paket dokumenata ne pravi.",
            [Fact::ConnectionOk->value => false],
            ["Snaga ({$k} kW) prelazi priključnu snagu ({$c} kW): paket dokumenata se ne pravi."],
        );
    }
}
