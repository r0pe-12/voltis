<?php

namespace App\Contracts;

use App\Contracts\Data\SimulateRequest;
use App\Contracts\Data\ValidateRequest;
use App\Contracts\Data\ValidateResult;
use Carbon\CarbonImmutable;

/**
 * The pv-engine service (design spec §6.4).
 */
interface PvEngineClient
{
    /**
     * The energy of every roof, hour by hour (`POST /simulate`).
     *
     * @return array<string, list<array{ts: CarbonImmutable, kwh: float}>> roof id ⇒ its hours
     */
    public function simulate(SimulateRequest $r): array;

    /**
     * The yearly yield of the engine over a PVGIS typical meteorological
     * year, compared with PVGIS (`POST /validate`).
     */
    public function validate(ValidateRequest $r): ValidateResult;
}
