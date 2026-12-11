<?php

namespace App\Console\Commands\Buildings;

use App\Services\Buildings\BuildingTileExporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('voltis:export-building-tiles {path : GeoJSONSeq za tippecanoe (scripts/build_pmtiles.sh)}')]
#[Description('Izvozi Overture zgrade u GeoJSONSeq za buildings.pmtiles (visina za 3D i indikativni potencijal)')]
class ExportBuildingTilesCommand extends Command
{
    /**
     * How many cells without an optimum the warning names.
     */
    private const int NAMED_FAILED_CELLS = 5;

    /**
     * Execute the console command. Cells without a PVGIS optimum only leave
     * their buildings without a potential, so they never fail the command.
     */
    public function handle(BuildingTileExporter $exporter): int
    {
        /** @var string $path */
        $path = $this->argument('path');

        $report = $exporter->export($path);

        $this->components->info("Izvezeno zgrada: {$report->buildings}; sa potencijalom: {$report->withPotential}; sa poznatom visinom: {$report->withKnownHeight}.");

        if ($report->failedCells !== []) {
            $count = count($report->failedCells);
            $examples = implode(', ', array_slice($report->failedCells, 0, self::NAMED_FAILED_CELLS));

            $this->components->warn("Ćelije bez PVGIS optimuma: {$count} (npr. {$examples}) — zgrade u njima nemaju potencijal.");
        }

        return self::SUCCESS;
    }
}
