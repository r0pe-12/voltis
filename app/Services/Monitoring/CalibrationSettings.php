<?php

namespace App\Services\Monitoring;

use App\Exceptions\MissingParameter;
use App\Support\Parameters;

/**
 * The calibration bounds from the parameters table (SPEC §6.5).
 */
final readonly class CalibrationSettings
{
    public function __construct(
        public int $minDays,
        public int $maxDays,
        public float $kMin,
        public float $kMax,
    ) {}

    /**
     * Reads the four calibration parameters; a parameter without a value throws MissingParameter.
     */
    public static function fromParameters(Parameters $parameters): self
    {
        return new self(
            minDays: (int) self::required($parameters, 'calibration_min_days'),
            maxDays: (int) self::required($parameters, 'calibration_max_days'),
            kMin: self::required($parameters, 'calibration_k_min'),
            kMax: self::required($parameters, 'calibration_k_max'),
        );
    }

    private static function required(Parameters $parameters, string $key): float
    {
        return $parameters->get($key)->value ?? throw new MissingParameter($key);
    }
}
