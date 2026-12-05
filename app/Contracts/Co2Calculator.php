<?php

namespace App\Contracts;

use App\Contracts\Data\Co2Result;

/**
 * The CO₂ a yearly production avoids.
 */
interface Co2Calculator
{
    public function calculate(float $kwhYear): Co2Result;
}
