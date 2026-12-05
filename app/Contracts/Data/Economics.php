<?php

namespace App\Contracts\Data;

/**
 * Investment, yearly savings and payback; null where a parameter has no
 * confirmed value.
 */
final readonly class Economics
{
    /**
     * @param  array<string, mixed>  $breakdown
     * @param  list<string>  $sourceKeys
     */
    public function __construct(
        public ?float $investment,
        public ?float $savingsYear,
        public ?float $paybackYears,
        public array $breakdown,
        public array $sourceKeys,
    ) {}
}
