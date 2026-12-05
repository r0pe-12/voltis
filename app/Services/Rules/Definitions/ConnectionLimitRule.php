<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R3: the connection caps the power, and the final power is rounded to
 * 0.1 kWp. A power that rounds below 0.1 kWp gives no final power at all; a
 * power the user chose is otherwise kept as it is.
 */
final class ConnectionLimitRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

    private const float MIN_KWP = 0.1;

    public function id(): string
    {
        return 'R3';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Priključna snaga ograničava';
    }

    public function basis(): string
    {
        return 'Zakon o OIE čl. 62 st. 1';
    }

    public function requires(): array
    {
        return [Fact::KwpAfterRoof, Fact::ConnectionKw, Fact::KwpOverride];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        $after = (float) $memory->get(Fact::KwpAfterRoof);
        $connection = (float) $memory->get(Fact::ConnectionKw);
        $override = $memory->get(Fact::KwpOverride);
        $rounded = round($after, self::PRECISION);

        if ($rounded < self::MIN_KWP) {
            return new RuleOutcome(
                false,
                'Ne važi: preporučena snaga je manja od 0,1 kWp.',
                [Fact::FinalKwp->value => null],
                ['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.'],
            );
        }

        if ($override !== null) {
            $o = RuleFormat::number((float) $override, self::PRECISION);

            return new RuleOutcome(
                false,
                "Ne važi: snagu si izabrao sam ({$o} kWp).",
                [Fact::FinalKwp->value => $rounded],
            );
        }

        $a = RuleFormat::number($after, self::PRECISION);
        $c = RuleFormat::number($connection, self::PRECISION);

        if ($after > $connection) {
            return new RuleOutcome(
                true,
                "{$a} kW je više od priključne snage ({$c} kW), pa je snaga {$c} kW.",
                [Fact::FinalKwp->value => round($connection, self::PRECISION)],
            );
        }

        if ($after < $connection) {
            return new RuleOutcome(
                false,
                "Ne važi: {$a} kW je manje od priključne snage ({$c} kW).",
                [Fact::FinalKwp->value => $rounded],
            );
        }

        return new RuleOutcome(
            false,
            "Ne važi: {$a} kW je jednako priključnoj snazi ({$c} kW).",
            [Fact::FinalKwp->value => $rounded],
        );
    }
}
