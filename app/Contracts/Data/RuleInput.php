<?php

namespace App\Contracts\Data;

/**
 * The facts the expert system starts from.
 */
final readonly class RuleInput
{
    /**
     * @param  float|null  $kwpOverride  `overrides.kwp`: the power the user chose; R9 checks this one
     */
    public function __construct(
        public float $annualConsumptionKwh,
        public float $specificYield,
        public ?float $maxRoofKwp,
        public float $connectionKw,
        public int $phases,
        public float $aspectDeg,
        public string $buildingType,
        public bool $inMontenegro,
        public bool $hasDiscount,
        public ?float $kwpOverride = null,
    ) {}
}
