<?php

namespace App\Contracts;

use App\Contracts\Data\FetchReport;

/**
 * The hourly fetch of the forecast and satellite series of saved roofs.
 */
interface SeriesFetcher
{
    public function run(): FetchReport;
}
