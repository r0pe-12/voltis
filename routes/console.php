<?php

use App\Jobs\FetchHourlySeries;
use App\Jobs\RecalibrateRoofs;
use App\Jobs\RefreshAssessments;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::job(new FetchHourlySeries)
    ->hourlyAt(25)
    ->timezone(config('voltis.timezone'))
    ->withoutOverlapping(50);

Schedule::job(new RecalibrateRoofs)
    ->dailyAt('03:00')
    ->timezone(config('voltis.timezone'))
    ->withoutOverlapping(50);

Schedule::job(new RefreshAssessments)
    ->weeklyOn(1, '04:00')
    ->timezone(config('voltis.timezone'))
    ->withoutOverlapping(50);
