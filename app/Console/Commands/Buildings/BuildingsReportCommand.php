<?php

namespace App\Console\Commands\Buildings;

use App\Services\Buildings\BuildingStatistics;
use App\Support\ImportBbox;
use Carbon\CarbonImmutable;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use InvalidArgumentException;

#[Signature('voltis:buildings-report
    {--release= : Izdanje Overture-a (podrazumijevano config voltis.overture_release)}
    {--output= : Putanja .md fajla; relativna je u odnosu na korijen projekta}')]
#[Description('Ispisuje statistiku Overture zgrada iz tabele buildings, a sa --output upisuje i Markdown izvještaj')]
class BuildingsReportCommand extends Command
{
    /**
     * Overture release names, e.g. 2026-11-19.0 (the same rule as scripts/load_buildings.sh).
     */
    private const string RELEASE_PATTERN = '/^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+\z/';

    /**
     * Execute the console command.
     *
     * The tables are always printed; a missing or malformed release or import
     * box only stops the Markdown report from being written.
     */
    public function handle(BuildingStatistics $statistics): int
    {
        $stats = $statistics->collect();

        $this->table(['Stavka', 'Broj', 'Udio'], BuildingStatistics::summaryRows($stats));
        $this->table(['Izvor', 'Broj', 'Udio'], BuildingStatistics::breakdownRows($stats['by_source'], $stats['total']));
        $this->table(['Klasa', 'Broj', 'Udio'], BuildingStatistics::breakdownRows($stats['by_class'], $stats['total']));

        $output = $this->stringOption('output');

        if ($output === null) {
            return self::SUCCESS;
        }

        $release = $this->stringOption('release') ?? $this->configuredRelease();

        if ($release === null) {
            $this->components->error('Izdanje Overture-a nije zadato — navedi --release ili OVERTURE_RELEASE u .env.');

            return self::FAILURE;
        }

        if (preg_match(self::RELEASE_PATTERN, $release) !== 1) {
            $this->components->error("Neispravno izdanje Overture-a: '{$release}' (npr. 2026-11-19.0).");

            return self::FAILURE;
        }

        try {
            $bbox = $this->importBoxes();
        } catch (InvalidArgumentException) {
            $this->components->error('Okvir uvoza (IMPORT_BBOX) nije ispravan — očekuje se jedan ili više okvira xmin,ymin,xmax,ymax odvojenih sa ;.');

            return self::FAILURE;
        }

        $path = str_starts_with($output, DIRECTORY_SEPARATOR) ? $output : base_path($output);

        File::ensureDirectoryExists(dirname($path));
        File::put($path, BuildingStatistics::toMarkdown($stats, $release, $bbox, CarbonImmutable::now()));

        $this->components->info("Izvještaj je upisan: {$path}");

        return self::SUCCESS;
    }

    /**
     * The option's value; null when it is not given or blank.
     */
    private function stringOption(string $name): ?string
    {
        $value = $this->option($name);

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    private function configuredRelease(): ?string
    {
        $release = config('voltis.overture_release');

        return is_string($release) && trim($release) !== '' ? trim($release) : null;
    }

    /**
     * The import boxes of ImportBbox, each "xmin,ymin,xmax,ymax", joined with ";".
     *
     * @throws InvalidArgumentException when the setting is empty or malformed
     */
    private function importBoxes(): string
    {
        return implode(';', array_map(
            fn (array $box): string => "{$box['xmin']},{$box['ymin']},{$box['xmax']},{$box['ymax']}",
            ImportBbox::boxes(),
        ));
    }
}
