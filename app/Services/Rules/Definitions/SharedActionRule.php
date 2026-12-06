<?php

namespace App\Services\Rules\Definitions;

use App\Services\Rules\Engine\Fact;
use App\Services\Rules\Engine\Rule;
use App\Services\Rules\Engine\RuleOutcome;
use App\Services\Rules\Engine\WorkingMemory;
use App\Services\Rules\RuleThresholds;

/**
 * R12: in a shared building the members sign a contract and choose a
 * representative, so the document pack is not made automatically.
 */
final class SharedActionRule implements Rule
{
    public function id(): string
    {
        return 'R12';
    }

    public function title(RuleThresholds $thresholds): string
    {
        return 'Zajedničko djelovanje u zgradi';
    }

    public function basis(): string
    {
        return 'Pravilnik 3.6.2026, čl. 9, 20–22';
    }

    public function requires(): array
    {
        return [Fact::SharedBuilding];
    }

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome
    {
        if ($memory->get(Fact::SharedBuilding) === true) {
            return new RuleOutcome(
                true,
                'Članovi zajednice potpisuju ugovor i biraju zastupnika; paket dokumenata se ne pravi automatski.',
                [Fact::PackBlockedShared->value => true],
            );
        }

        return new RuleOutcome(
            false,
            'Ne važi: objekat nije stambena zgrada sa više stanova.',
            [Fact::PackBlockedShared->value => false],
        );
    }
}
