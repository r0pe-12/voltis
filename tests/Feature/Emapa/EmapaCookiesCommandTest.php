<?php

use App\Services\Sources\Emapa\HttpEmapaClient;
use Illuminate\Support\Facades\Cache;

it('writes the cookies into the cache and clears the pause', function (): void {
    Cache::put(HttpEmapaClient::PAUSE_KEY, true, now()->addMinutes(5));

    $this->artisan('voltis:emapa-cookies', [
        '--cf-clearance' => 'cf-123',
        '--ek-human' => 'ek-456',
        '--extra' => 'foo=bar',
        '--ttl' => 1,
    ])->assertSuccessful();

    expect(Cache::get(HttpEmapaClient::COOKIES_KEY))->toBe([
        'cf_clearance' => 'cf-123',
        'ek_human' => 'ek-456',
        'extra' => 'foo=bar',
    ])->and(Cache::has(HttpEmapaClient::PAUSE_KEY))->toBeFalse();
});

it('forgets the stored cookies and the pause with --forget', function (): void {
    Cache::put(HttpEmapaClient::COOKIES_KEY, ['cf_clearance' => 'x']);
    Cache::put(HttpEmapaClient::PAUSE_KEY, true, now()->addMinutes(5));

    $this->artisan('voltis:emapa-cookies', ['--forget' => true])->assertSuccessful();

    expect(Cache::has(HttpEmapaClient::COOKIES_KEY))->toBeFalse()
        ->and(Cache::has(HttpEmapaClient::PAUSE_KEY))->toBeFalse();
});

it('refuses a call without any option or --forget', function (): void {
    $this->artisan('voltis:emapa-cookies')->assertExitCode(2);
});
