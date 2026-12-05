<?php

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Mail;

/**
 * magic-link.json is the answer at 2026-12-04T09:45:49Z: the link expires 15 minutes later.
 */
it('sends a magic link in the shape of magic-link.json', function (): void {
    Mail::fake();
    $this->travelTo(CarbonImmutable::parse('2026-12-04T09:45:49Z'));

    $response = $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me']);

    $response->assertOk();
    expectMatchesContract($response, 'magic-link.json');
})->skip('tok: auth-roofs');
