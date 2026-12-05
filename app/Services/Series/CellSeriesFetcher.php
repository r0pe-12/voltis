<?php

namespace App\Services\Series;

use App\Contracts\Data\FetchReport;
use App\Contracts\SeriesFetcher;
use App\Exceptions\NotImplemented;

/**
 * Placeholder of phase A; the series stream implements it.
 */
class CellSeriesFetcher implements SeriesFetcher
{
    public function run(): FetchReport
    {
        throw new NotImplemented(__METHOD__);
    }
}
