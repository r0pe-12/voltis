<?php

namespace Tests\Feature\Monitoring;

use Illuminate\Support\Facades\File;

/**
 * Production entry examples shared by the tests of the monitoring-api stream.
 */
final class PreviewFixtures
{
    /**
     * The CSV of the design (unos-proizvodnje-1440.png), as the phase A contract
     * test sends it from resources/js/fixtures/production.request.json.
     */
    public static function designCsv(): string
    {
        return (string) File::json(resource_path('js/fixtures/production.request.json'), JSON_THROW_ON_ERROR)['csv'];
    }
}
