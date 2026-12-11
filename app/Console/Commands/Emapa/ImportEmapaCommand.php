<?php

namespace App\Console\Commands\Emapa;

use App\Services\Sources\Emapa\EmapaBulkImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * Imports the downloaded eMapa address and street files. Without files it
 * does nothing, and geocoding goes through Nominatim.
 */
#[Signature('voltis:import-emapa {--dir= : Folder sa voltis-emapa-*.ndjson fajlovima (podrazumijevano storage/app/emapa)}')]
#[Description('Uvozi eMapa adrese i ulice iz preuzetih NDJSON fajlova')]
class ImportEmapaCommand extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(EmapaBulkImporter $importer): int
    {
        $dir = $this->option('dir');
        $dir = is_string($dir) && $dir !== '' ? $dir : storage_path('app/emapa');

        $report = $importer->import($dir);

        if ($report->files === 0) {
            $this->components->info("Nema eMapa fajlova u {$dir}; ništa nije uvezeno.");

            return self::SUCCESS;
        }

        foreach ($report->skipped as $skipped) {
            $this->components->warn($skipped);
        }

        $count = count($report->skipped);

        $this->components->info("Uvezeno — fajlova: {$report->files}, adresa: {$report->addresses}, ulica: {$report->streets}, preskočeno: {$count}.");

        return self::SUCCESS;
    }
}
