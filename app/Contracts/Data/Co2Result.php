<?php

namespace App\Contracts\Data;

/**
 * CO₂ avoided in a year, in kg; null where the emission factor has no
 * confirmed value.
 */
final readonly class Co2Result
{
    public function __construct(
        public ?float $ifi,
        public ?float $gridLow,
        public ?float $gridHigh,
    ) {}
}
