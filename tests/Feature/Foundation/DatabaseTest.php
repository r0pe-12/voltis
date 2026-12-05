<?php

use Illuminate\Http\Client\StrayRequestException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

it('has postgis and pg_trgm', function (): void {
    expect(DB::scalar('select PostGIS_Version()'))->not->toBeEmpty()
        ->and(DB::scalar("select count(*) from pg_extension where extname = 'pg_trgm'"))->toBe(1);
});

it('blocks stray http in tests', function (): void {
    expect(fn () => Http::get('https://example.com'))->toThrow(StrayRequestException::class);
});

it('speaks Montenegrin in validation', function (): void {
    expect(__('validation.required', ['attribute' => 'email']))->toContain('obavezno');
});
