<?php

namespace App\Contracts;

use App\Contracts\Data\FetchReport;

/**
 * The hourly fetch of the forecast and satellite series of saved roofs, and
 * its backfill over the last days.
 */
interface SeriesFetcher
{
    public function run(): FetchReport;

    /**
     * The same layers as run(), reaching $days back, for every tracked roof
     * or only the roof with the given id.
     */
    public function backfill(int $days, ?int $roofId = null): FetchReport;
}
