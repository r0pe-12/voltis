<?php

namespace App\Services\Rules\Engine;

use App\Services\Rules\RuleThresholds;

/**
 * One rule of the expert system. The chainer evaluates it once, as soon as
 * every fact it requires is in the working memory.
 */
interface Rule
{
    public function id(): string;

    public function title(RuleThresholds $thresholds): string;

    public function basis(): string;

    /**
     * @return list<Fact>
     */
    public function requires(): array;

    public function evaluate(WorkingMemory $memory, RuleThresholds $thresholds): RuleOutcome;
}
