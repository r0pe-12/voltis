<?php

use App\Mail\MagicLinkMail;
use App\Models\User;
use App\Services\Auth\MagicLinkBroker;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * POST /auth/magic-link creates the account on first use, stores only the
 * SHA-256 hash of the token and queues the email with the sign-in link.
 */
beforeEach(function (): void {
    Mail::fake();
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
});

it('sends a magic link to a new email', function (): void {
    $response = $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me']);

    $response->assertOk()->assertExactJson([
        'message' => 'Poslali smo link za prijavu na ime@primjer.me.',
        'email' => 'ime@primjer.me',
        'expires_at' => '2026-12-04T10:15:00Z',
    ]);
    expectMatchesContract($response, 'magic-link.json');

    $user = User::sole();
    $row = DB::table('magic_link_tokens')->sole();
    expect($user->email)->toBe('ime@primjer.me')
        ->and($row->user_id)->toBe($user->id)
        ->and($row->used_at)->toBeNull()
        ->and(CarbonImmutable::parse($row->expires_at)->equalTo('2026-12-04T10:15:00Z'))->toBeTrue();

    Mail::assertQueued(MagicLinkMail::class, function (MagicLinkMail $mail) use ($row) {
        $token = Str::of($mail->url)->after('/auth/consume/')->before('?')->toString();

        return $mail->hasTo('ime@primjer.me')
            && strlen($token) === 64
            && MagicLinkBroker::hash($token) === trim($row->token_hash)
            && ! str_contains($row->token_hash, $token);
    });
});

it('normalizes the email so one person has one account', function (): void {
    $first = $this->postJson(route('auth.magic-link'), ['email' => ' Ime@Primjer.ME ']);
    $second = $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me']);

    $first->assertOk();
    $second->assertOk();
    expect($first->json('email'))->toBe('ime@primjer.me')
        ->and($second->json('email'))->toBe('ime@primjer.me')
        ->and(User::count())->toBe(1)
        ->and(User::sole()->email)->toBe('ime@primjer.me')
        ->and(DB::table('magic_link_tokens')->count())->toBe(2);
    Mail::assertQueuedCount(2);
    Mail::assertQueued(MagicLinkMail::class, fn (MagicLinkMail $mail): bool => $mail->hasTo('ime@primjer.me'));
});

it('answers the same for a known email', function (): void {
    $user = User::factory()->create(['email' => 'ime@primjer.me']);

    $response = $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me']);

    $response->assertOk()->assertExactJson([
        'message' => 'Poslali smo link za prijavu na ime@primjer.me.',
        'email' => 'ime@primjer.me',
        'expires_at' => '2026-12-04T10:15:00Z',
    ]);
    expect(User::count())->toBe(1)
        ->and(DB::table('magic_link_tokens')->sole()->user_id)->toBe($user->id);
});

it('rejects an invalid email', function (array $body): void {
    $response = $this->postJson(route('auth.magic-link'), $body);

    $response->assertUnprocessable()->assertJsonValidationErrors(['email']);
    expect(User::count())->toBe(0)
        ->and(DB::table('magic_link_tokens')->count())->toBe(0);
    Mail::assertNothingQueued();
})->with([
    'missing' => [[]],
    'empty' => [['email' => '']],
    'not an email' => [['email' => 'nije-email']],
    'longer than 254 characters' => [['email' => str_repeat('a', 250).'@x.me']],
    'only spaces' => [['email' => '   ']],
    'a list' => [['email' => ['ime@primjer.me']]],
    'a number' => [['email' => 12345]],
]);

it('carries the assessment into the link', function (): void {
    $response = $this->postJson(route('auth.magic-link'), [
        'email' => 'ime@primjer.me',
        'assessment_id' => '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61',
    ]);

    $response->assertOk();
    Mail::assertQueued(MagicLinkMail::class, function (MagicLinkMail $mail): bool {
        $token = Str::of($mail->url)->after('/auth/consume/')->before('?')->toString();

        return str_ends_with($mail->url, '?assessment=0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61')
            && $mail->url === route('auth.consume', ['token' => $token, 'assessment' => '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61']);
    });

    $this->postJson(route('auth.magic-link'), ['email' => 'drugi@primjer.me', 'assessment_id' => 'abc'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['assessment_id']);
    expect(User::where('email', 'drugi@primjer.me')->exists())->toBeFalse();
    Mail::assertQueuedCount(1);
});

it('sends an absolute link without an assessment when none is given', function (): void {
    $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me', 'assessment_id' => null])->assertOk();

    Mail::assertQueued(MagicLinkMail::class, function (MagicLinkMail $mail): bool {
        $token = Str::after($mail->url, '/auth/consume/');

        return $mail->url === route('auth.consume', ['token' => $token])
            && str_starts_with($mail->url, config('app.url').'/auth/consume/')
            && ctype_alnum($token)
            && ! str_contains($mail->url, '?');
    });
});

it('builds the link from APP_URL, not from a forged Host header', function (): void {
    $this->postJson('https://evil.example/auth/magic-link', ['email' => 'ime@primjer.me'])->assertOk();

    Mail::assertQueued(MagicLinkMail::class, fn (MagicLinkMail $mail): bool => str_starts_with($mail->url, rtrim(config()->string('app.url'), '/').'/auth/consume/')
        && ! str_contains($mail->url, 'evil.example'));
});

it('throttles repeated requests for the same email', function (): void {
    foreach (range(1, 5) as $attempt) {
        $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me'])->assertOk();
    }

    $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me'])->assertTooManyRequests();
    expect(DB::table('magic_link_tokens')->count())->toBe(5);
    Mail::assertQueuedCount(5);
});

it('writes the link into the email', function (): void {
    $url = 'https://voltis.test/auth/consume/'.str_repeat('a', 64);
    $mail = new MagicLinkMail($url);

    $mail->assertHasSubject('Link za prijavu na Voltis');
    $mail->assertSeeInHtml($url);
    $mail->assertSeeInHtml('Prijavi se');
    $mail->assertSeeInHtml('Link važi 15 minuta i može se iskoristiti jednom.');
    $mail->assertSeeInText($url);
});

it('renders the branded Montenegrin email with a button, a spare link and a plain-text part', function (): void {
    config()->set('app.url', 'https://voltis.simonovicp.com');
    $url = 'https://voltis.simonovicp.com/auth/consume/'.str_repeat('b', 64).'?assessment=0196f0aa-1111-7222-8333-444455556666';
    $mail = new MagicLinkMail($url);
    $html = $mail->render();

    expect($html)
        ->toContain('<a href="'.$url.'" target="_blank" class="v-button" style="display:inline-block; text-decoration:none; mso-hide:all;"><img src="https://voltis.simonovicp.com/mail/dugme-prijavi-se.png" width="220" height="48" alt="Prijavi se"')
        ->toContain('<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="'.$url.'"')
        ->toContain('>'.$url.'</a>')
        ->toContain('<img src="https://voltis.simonovicp.com/mail/voltis-zaglavlje.png" width="598" height="96" alt="Voltis"')
        ->not->toContain('bgcolor="#0A1220"')
        ->toContain('<meta name="color-scheme" content="light dark">')
        ->toContain('lang="sr-Latn-ME"')
        ->not->toContain('All rights reserved')
        ->not->toContain('—');

    $mail->assertSeeInOrderInHtml([
        'Jedan klik i u nalogu si. Link važi 15 minuta.',
        'Prijavi se na Voltis',
        'Lozinka ti ne treba.',
        'Dugme ne radi? Kopiraj ovaj link u pregledač:',
        'Ako nisi tražio prijavu, ignoriši ovaj mail.',
        'voltis.simonovicp.com',
    ]);
    $mail->assertSeeInOrderInText([
        'Prijavi se na Voltis',
        $url,
        'Link važi 15 minuta i može se iskoristiti jednom.',
        'Ako nisi tražio prijavu, ignoriši ovaj mail.',
        'https://voltis.simonovicp.com',
    ]);
    $mail->assertDontSeeInText('<');
});

it('ships the email images as small PNGs in public', function (string $file, int $width, int $height): void {
    $image = public_path('mail/'.$file);

    expect($image)->toBeFile()
        ->and(filesize($image))->toBeLessThan(20_000)
        ->and(getimagesize($image))->toMatchArray([0 => $width, 1 => $height, 'mime' => 'image/png']);
})->with([
    'header band, dark with the logo baked in, 2x' => ['voltis-zaglavlje.png', 1200, 192],
    'button with its label baked in, 2x' => ['dugme-prijavi-se.png', 440, 96],
    'logo of the first version, still linked from sent emails' => ['voltis-logo-na-tamnoj.png', 384, 135],
]);
