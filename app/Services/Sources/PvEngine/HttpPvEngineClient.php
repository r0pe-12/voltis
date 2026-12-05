<?php

namespace App\Services\Sources\PvEngine;

use App\Contracts\Data\SimulateRequest;
use App\Contracts\Data\ValidateRequest;
use App\Contracts\Data\ValidateResult;
use App\Contracts\PvEngineClient;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the series stream implements it.
 */
class HttpPvEngineClient implements PvEngineClient
{
    public function simulate(SimulateRequest $r): array
    {
        throw new NotImplemented(__METHOD__);
    }

    public function validate(ValidateRequest $r): ValidateResult
    {
        throw new NotImplemented(__METHOD__);
    }
}
