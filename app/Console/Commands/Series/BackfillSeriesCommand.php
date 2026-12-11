<?php

namespace App\Console\Commands\Series;

use App\Contracts\SeriesFetcher;
use App\Exceptions\MissingParameter;
use App\Services\Series\TrackedRoof;
use App\Services\Series\TrackedRoofRepository;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * voltis:backfill-series: the expected (Open-Meteo forecast) and measured
 * (Open-Meteo satellite) hours of the tracked roofs over the last days, by
 * the same path as the hourly fetch (SeriesFetcher::backfill()). Nothing is
 * made up: an hour a source has no value for stays empty, and the actual
 * production of the owner is never touched.
 *
 * A day count outside 1–92 (the reach of the forecast archive of
 * Open-Meteo) and a roof the fetch does not track stop it before any request.
 * A cell with a failed layer is listed and the command fails; the hours that
 * did arrive are still written.
 */
#[Signature('voltis:backfill-series {--days=14 : how many days back, 1 to 92} {--roof= : only this roof id; default: every tracked roof}')]
#[Description('Fill the expected and measured hourly series of tracked roofs over the last days')]
class BackfillSeriesCommand extends Command
{
    private const int MIN_DAYS = 1;

    private const int MAX_DAYS = 92;

    /**
     * Execute the console command.
     *
     * @throws MissingParameter when a parameter of pv-engine has no value
     */
    public function handle(SeriesFetcher $fetcher, TrackedRoofRepository $trackedRoofs): int
    {
        $days = filter_var($this->option('days'), FILTER_VALIDATE_INT, [
            'options' => ['min_range' => self::MIN_DAYS, 'max_range' => self::MAX_DAYS],
        ]);

        if ($days === false) {
            $this->error('--days must be a whole number from '.self::MIN_DAYS.' to '.self::MAX_DAYS.'.');

            return self::FAILURE;
        }

        $roofId = null;

        if ($this->option('roof') !== null) {
            $roofId = filter_var($this->option('roof'), FILTER_VALIDATE_INT);
            $isTracked = $roofId !== false
                && $trackedRoofs->tracked()->contains(fn (TrackedRoof $roof): bool => $roof->id === $roofId);

            if (! $isTracked) {
                $this->error("Roof {$this->option('roof')} is not tracked by the hourly fetch.");

                return self::FAILURE;
            }
        }

        $report = $fetcher->backfill($days, $roofId);

        $this->info(sprintf(
            'Backfilled %d %s: %d %s in %d %s, %d hours written.',
            $days,
            Str::plural('day', $days),
            $report->roofs,
            Str::plural('roof', $report->roofs),
            $report->cells,
            Str::plural('cell', $report->cells),
            $report->hoursWritten,
        ));

        foreach ($report->failedCells as $cell => $layers) {
            $this->warn("{$cell}: ".implode(', ', $layers).' failed');
        }

        return $report->failedCells === [] ? self::SUCCESS : self::FAILURE;
    }
}
