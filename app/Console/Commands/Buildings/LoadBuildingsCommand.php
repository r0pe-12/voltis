<?php

namespace App\Console\Commands\Buildings;

use App\Services\Buildings\MissingBorder;
use App\Services\Buildings\OvertureBuildingLoader;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('voltis:load-buildings {path : NDJSON iz scripts/load_buildings.sh}')]
#[Description('Učitava Overture zgrade iz NDJSON-a u tabelu buildings (samo zgrade koje sijeku granicu Crne Gore)')]
class LoadBuildingsCommand extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(OvertureBuildingLoader $loader): int
    {
        /** @var string $path */
        $path = $this->argument('path');

        if (! is_file($path)) {
            $this->components->error("Fajl ne postoji: {$path}");

            return self::FAILURE;
        }

        if (! is_readable($path)) {
            $this->components->error("Fajl nije moguće pročitati: {$path}");

            return self::FAILURE;
        }

        try {
            $report = $loader->load($path);
        } catch (MissingBorder) {
            $this->components->error('Granica Crne Gore nije učitana — pokreni php artisan db:seed --class=MontenegroBorderSeeder.');

            return self::FAILURE;
        }

        foreach ($report->skipped as $skipped) {
            $this->components->warn($skipped);
        }

        $count = count($report->skipped);
        $this->components->info("Učitano zgrada: {$report->loaded}, van Crne Gore: {$report->outsideBorder}, preskočeno: {$count}.");

        return self::SUCCESS;
    }
}
