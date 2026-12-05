<?php

use Illuminate\Support\Facades\Artisan;

it('registers the voltis dev processes', function (): void {
    Artisan::call('dev:list');
    $output = Artisan::output();

    expect($output)->toContain('scheduler')->toContain('pv-engine');
    expect($output)->not->toContain('server');
});
