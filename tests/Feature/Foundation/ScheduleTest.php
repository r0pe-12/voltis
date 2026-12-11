<?php

use App\Contracts\AssessmentService;
use App\Contracts\Calibrator;
use App\Contracts\Data\FetchReport;
use App\Contracts\SeriesFetcher;
use App\Jobs\FetchHourlySeries;
use App\Jobs\RecalibrateRoofs;
use App\Jobs\RefreshAssessments;
use App\Models\Roof;
use Carbon\CarbonImmutable;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Queue\ShouldQueue;

use function Pest\Laravel\mock;

it('schedules each job at its time in the Podgorica timezone', function (string $job, string $expression): void {
    $events = collect(app(Schedule::class)->events())
        ->filter(fn (Event $event): bool => $event->description === $job)
        ->values();

    expect($events)->toHaveCount(1);
    expect($events[0]->expression)->toBe($expression)
        ->and($events[0]->timezone)->toBe('Europe/Podgorica')
        ->and($events[0]->withoutOverlapping)->toBeTrue()
        ->and($events[0]->expiresAt)->toBe(50);
})->with([
    'hourly series' => [FetchHourlySeries::class, '25 * * * *'],
    'nightly recalibration' => [RecalibrateRoofs::class, '0 3 * * *'],
    'weekly assessment refresh' => [RefreshAssessments::class, '0 4 * * 1'],
]);

it('queues each job for a single attempt', function (string $job): void {
    $instance = new $job;

    expect($instance)->toBeInstanceOf(ShouldQueue::class)
        ->toHaveProperty('tries', 1);
})->with([
    'hourly series' => [FetchHourlySeries::class],
    'nightly recalibration' => [RecalibrateRoofs::class],
    'weekly assessment refresh' => [RefreshAssessments::class],
]);

it('gives the hourly series run a timeout below the queue retry_after', function (string $connection): void {
    $timeout = (new FetchHourlySeries)->timeout;

    expect($timeout)->toBe(420)
        ->and(config("queue.connections.{$connection}.retry_after"))->toBe(480)->toBeGreaterThan($timeout);
})->with([
    'redis' => ['redis'],
    'database' => ['database'],
]);

it('calibrates every saved roof', function (): void {
    $roofs = Roof::factory()->count(2)->create();
    $calibratedRoofIds = [];
    mock(Calibrator::class)->shouldReceive('calibrate')
        ->andReturnUsing(function (Roof $roof) use (&$calibratedRoofIds): null {
            $calibratedRoofIds[] = $roof->id;

            return null;
        });

    RecalibrateRoofs::dispatchSync();

    expect($calibratedRoofIds)->toBe($roofs->pluck('id')->all());
});

it('skips a run that starts while the previous run is still going', function (string $job, string $contract, string $method, mixed $result): void {
    Roof::factory()->create();
    $runs = 0;
    mock($contract)->shouldReceive($method)
        ->andReturnUsing(function () use ($job, $result, &$runs): mixed {
            $runs++;

            if ($runs === 1) {
                $job::dispatchSync();
            }

            return $result;
        });

    $job::dispatchSync();
    $job::dispatchSync();

    expect($runs)->toBe(2);
})->with([
    'hourly series' => [FetchHourlySeries::class, SeriesFetcher::class, 'run', new FetchReport(1, 1, 48, [], CarbonImmutable::parse('2026-12-04T09:25:00Z'))],
    'nightly recalibration' => [RecalibrateRoofs::class, Calibrator::class, 'calibrate', null],
    'weekly assessment refresh' => [RefreshAssessments::class, AssessmentService::class, 'refreshStale', 0],
]);
