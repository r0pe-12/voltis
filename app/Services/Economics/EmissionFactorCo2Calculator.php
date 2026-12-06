<?php

namespace App\Services\Economics;

use App\Contracts\Co2Calculator;
use App\Contracts\Data\Co2Result;
use App\Support\Parameters;
use InvalidArgumentException;

/**
 * CO₂ avoided by a yearly production, by the IFI grid emission factor valid
 * today (design spec §13). There is a single factor: gridLow and gridHigh are
 * always null, their keys do not exist (team decision).
 */
class EmissionFactorCo2Calculator implements Co2Calculator
{
    private const string EMISSION_FACTOR_KEY = 'emission_factor_ifi';

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * Kilograms of CO₂, rounded to whole kg; null while the factor has no value.
     *
     * @throws InvalidArgumentException when the production is negative
     */
    public function calculate(float $kwhYear): Co2Result
    {
        if ($kwhYear < 0) {
            throw new InvalidArgumentException("Yearly production must not be negative, got {$kwhYear} kWh.");
        }

        $factor = $this->parameters->get(self::EMISSION_FACTOR_KEY)->value;

        return new Co2Result(
            ifi: $factor === null ? null : round($kwhYear * $factor),
            gridLow: null,
            gridHigh: null,
        );
    }
}
