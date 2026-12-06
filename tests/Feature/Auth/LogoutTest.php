<?php

use App\Models\User;

/**
 * POST /auth/logout ends the session and sends the user to the landing page.
 */
it('logs out and goes home', function (): void {
    $user = User::factory()->create();

    $response = $this->actingAs($user)->post(route('auth.logout'));

    $response->assertRedirect('/');
    $this->assertGuest();
});

it('forgets the session and issues a new CSRF token', function (): void {
    $user = User::factory()->create();

    $response = $this->actingAs($user)
        ->withSession(['_token' => 'old-token', 'probe' => 'still here'])
        ->post(route('auth.logout'));

    $response->assertRedirect('/')->assertSessionMissing('probe');
    expect(session()->token())->toBeString()->not->toBe('old-token');
});
