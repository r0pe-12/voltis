<?php

namespace App\Jobs;

use App\Contracts\AssessmentService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;

/**
 * Refreshes the PVGIS assessments older than 30 days, every week.
 */
class RefreshAssessments implements ShouldQueue
{
    use Queueable;

    /**
     * The number of times the job may be attempted.
     */
    public int $tries = 1;

    /**
     * Execute the job.
     */
    public function handle(AssessmentService $service): void
    {
        $service->refreshStale();
    }

    /**
     * A run that starts while the previous one is still going is dropped, not
     * released, since a released job would exceed its single attempt. The lock
     * expires within 50 minutes, so a worker that died holding it never blocks
     * the next run.
     *
     * @return list<object>
     */
    public function middleware(): array
    {
        return [(new WithoutOverlapping)->dontRelease()->expireAfter(50 * 60)];
    }
}
