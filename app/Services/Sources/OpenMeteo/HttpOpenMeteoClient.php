<?php

namespace App\Services\Sources\OpenMeteo;

use App\Contracts\OpenMeteoClient;
use App\Exceptions\NotImplemented;
use Carbon\CarbonImmutable;

/**
 * Placeholder of phase A; the series stream implements it.
 */
class HttpOpenMeteoClient implements OpenMeteoClient
{
    public function forecast(array $cells): array
    {
        throw new NotImplemented(__METHOD__);
    }

    public function satellite(string $cell, CarbonImmutable $from, CarbonImmutable $to): array
    {
        throw new NotImplemented(__METHOD__);
    }
}
