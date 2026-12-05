<?php

namespace App\Contracts\Data;

/**
 * The outcome of one rule; `fired` is null when the rule could not be
 * evaluated.
 */
final readonly class RuleResult
{
    public function __construct(
        public string $id,
        public ?bool $fired,
        public string $title,
        public string $explanation,
        public string $basis,
    ) {}
}
