<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleFormat;
use App\Services\Rules\RuleThresholds;

/**
 * R3: the connection caps the power, and the final power is given to
 * 0.1 kWp. The system is never above the connection (Zakon o OIE čl. 62
 * st. 1), so the power as shown is compared with the exact connection and a
 * cap is the connection rounded down (3.68 → 3.6). A power or a cap below
 * 0.1 kWp gives no final power at all; a power the user chose is otherwise
 * kept as it is, and R9 decides the pack for it.
 */
final class ConnectionLimitRule implements Rule
{
    /**
     * Power is given to 0.1 kWp (SPEC §7).
     */
    private const int PRECISION = 1;

    /**
     * The connection is shown to 0.01 kW, the precision of a real connection
     * (phases × A × 0,23 kW), so a 3,68 kW connection never reads as
     * "priključne snage (3,7 kW), pa je snaga 3,6 kW".
     */
    private const int CONNECTION_PRECISION = 2;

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
        $afterRoof = (float) $memory->get(Fact::KwpAfterRoof);
        $connection = (float) $memory->get(Fact::ConnectionKw);
        $override = $memory->get(Fact::KwpOverride);
        $shown = round($afterRoof, self::PRECISION);

        if ($shown < self::MIN_KWP) {
            return $this->belowMinimum();
        }

        if ($override !== null) {
            $chosenText = RuleFormat::number((float) $override, self::PRECISION);

            return new RuleOutcome(
                false,
                "Ne važi: snagu si izabrao sam ({$chosenText} kWp).",
                [Fact::FinalKwp->value => $shown],
            );
        }

        $powerText = RuleFormat::number($afterRoof, self::PRECISION);
        $connectionText = RuleFormat::number($connection, self::CONNECTION_PRECISION);

        if ($shown > $connection) {
            $cap = $this->roundedDown($connection);

            if ($cap < self::MIN_KWP) {
                return $this->belowMinimum();
            }

            $capText = RuleFormat::number($cap, self::PRECISION);

            return new RuleOutcome(
                true,
                "{$powerText} kW je više od priključne snage ({$connectionText} kW), pa je snaga {$capText} kW.",
                [Fact::FinalKwp->value => $cap],
            );
        }

        if ($shown < $connection) {
            return new RuleOutcome(
                false,
                "Ne važi: {$powerText} kW je manje od priključne snage ({$connectionText} kW).",
                [Fact::FinalKwp->value => $shown],
            );
        }

        return new RuleOutcome(
            false,
            "Ne važi: {$powerText} kW je jednako priključnoj snazi ({$connectionText} kW).",
            [Fact::FinalKwp->value => $shown],
        );
    }

    /**
     * No final power: the T5 warning, shared literally with the other streams.
     */
    private function belowMinimum(): RuleOutcome
    {
        return new RuleOutcome(
            false,
            'Ne važi: preporučena snaga je manja od 0,1 kWp.',
            [Fact::FinalKwp->value => null],
            ['Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.'],
        );
    }

    /**
     * The connection rounded down to 0.1 kW (17.25 → 17.2): the largest
     * 0.1 kW step that is not above the connection. The connection times 10
     * can land a hair off a whole number in floats, so the step floor() gives
     * is checked against the exact connection both ways: a connection that
     * is itself a 0.1 kW step keeps it, and the cap is never above the
     * connection, so R9 always accepts it.
     */
    private function roundedDown(float $connection): float
    {
        $scale = 10 ** self::PRECISION;
        $steps = floor($connection * $scale);

        if (($steps + 1) / $scale <= $connection) {
            $steps++;
        }

        if ($steps / $scale > $connection) {
            $steps--;
        }

        return $steps / $scale;
    }
}
