<?php

use App\Jobs\FetchHourlySeries;
use App\Mail\MagicLinkMail;
use App\Models\User;
use App\Services\Auth\MagicLinkBroker;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Tests\Feature\Roofs\RoofsFixtures;

/**
 * GET /auth/consume/{token} signs the user in once and sends them to Moj krov;
 * a used, expired, unknown or malformed link ends on /prijava with a message,
 * and a HEAD request (mail scanners) leaves the link unused.
 */
beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
});

/**
 * Sends a sign-in link the way POST /auth/magic-link does and returns the
 * absolute URL from the queued email.
 */
function issueLink(string $email = 'ime@primjer.me', ?string $assessmentId = null): string
{
    Mail::fake();
    app(MagicLinkBroker::class)->send($email, $assessmentId);

    return Mail::queued(MagicLinkMail::class)->last()->url;
}

it('logs the user in once and sends them to Moj krov', function (): void {
    $url = issueLink();

    $response = $this->get($url);

    $response->assertRedirect('/moj-krov');
    $this->assertAuthenticatedAs(User::sole());
    expect(CarbonImmutable::parse(DB::table('magic_link_tokens')->sole()->used_at)->equalTo('2026-12-04T10:00:00Z'))->toBeTrue();
});

it('refuses a link that was already used', function (): void {
    $url = issueLink();
    $this->get($url)->assertRedirect('/moj-krov');
    Auth::logout();
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:05:00Z'));

    $response = $this->get($url);

    $response->assertRedirect('/prijava')
        ->assertInertiaFlash('error', 'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.');
    $this->assertGuest();
    expect(CarbonImmutable::parse(DB::table('magic_link_tokens')->sole()->used_at)->equalTo('2026-12-04T10:00:00Z'))->toBeTrue();
});

it('refuses an expired link', function (string $openedAt): void {
    $expired = issueLink();
    $fresh = issueLink();

    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:14:59Z'));
    $this->get($fresh)->assertRedirect('/moj-krov');
    $this->assertAuthenticatedAs(User::sole());
    Auth::logout();

    $this->travelTo(CarbonImmutable::parse($openedAt));
    $response = $this->get($expired);

    $response->assertRedirect('/prijava')
        ->assertInertiaFlash('error', 'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.');
    $this->assertGuest();
    expect(DB::table('magic_link_tokens')->whereNull('used_at')->count())->toBe(1);
})->with([
    'one second after it expires' => ['2026-12-04T10:15:01Z'],
    'at the instant it expires' => ['2026-12-04T10:15:00Z'],
]);

it('refuses unknown or malformed tokens', function (string $token): void {
    issueLink();

    $response = $this->get('/auth/consume/'.$token);

    $response->assertRedirect('/prijava')
        ->assertInertiaFlash('error', 'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.');
    $this->assertGuest();
    expect(DB::table('magic_link_tokens')->sole()->used_at)->toBeNull();
})->with([
    'too short' => ['x'],
    'well-formed but unknown' => [str_repeat('a', 64)],
    'too long' => [str_repeat('a', 65)],
    'path traversal' => ['..%2F..%2Fetc'],
    'not only letters and digits' => [str_repeat('a', 63).'-'],
]);

it('does not query the database for a malformed token', function (string $token): void {
    DB::enableQueryLog();

    $user = app(MagicLinkBroker::class)->consume($token);

    expect($user)->toBeNull()
        ->and(DB::getQueryLog())->toBeEmpty();
})->with([
    'too short' => ['x'],
    'too long' => [str_repeat('a', 65)],
    'not only letters and digits' => [str_repeat('a', 63).'-'],
    'multibyte letter' => [str_repeat('a', 62).'č'],
]);

it('does not spend the link on a HEAD request', function (): void {
    $url = issueLink();

    $response = $this->call('HEAD', $url);

    $response->assertOk();
    expect(DB::table('magic_link_tokens')->sole()->used_at)->toBeNull();
    $this->assertGuest();

    $this->get($url)->assertRedirect('/moj-krov');
    $this->assertAuthenticatedAs(User::sole());
});

it('keeps an older link valid after a new one is sent', function (): void {
    $older = issueLink();
    issueLink();

    $response = $this->get($older);

    $response->assertRedirect('/moj-krov');
    $this->assertAuthenticatedAs(User::sole());
    expect(DB::table('magic_link_tokens')->whereNull('used_at')->count())->toBe(1);
});

it('signs in the account the link was sent to', function (): void {
    User::factory()->create(['email' => 'prvi@primjer.me']);
    $url = issueLink('drugi@primjer.me');

    $this->get($url)->assertRedirect('/moj-krov');

    $this->assertAuthenticatedAs(User::where('email', 'drugi@primjer.me')->sole());
});

it('remembers the sign-in and starts a new session', function (): void {
    $url = issueLink();
    $planted = str_repeat('s', 40);
    $this->withCookie(config()->string('session.cookie'), $planted);

    // Control: the planted cookie is honoured on this route (head(), unlike
    // call(), sends the default cookies), so the check below is meaningful.
    $this->head($url)->assertOk();
    expect(session()->getId())->toBe($planted);

    $response = $this->get($url);

    $response->assertRedirect('/moj-krov')
        ->assertCookie(Auth::guard('web')->getRecallerName());
    expect(session()->getId())->not->toBe($planted);
});

it('saves the roof from the assessment in the link', function (): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);
    $assessment = RoofsFixtures::assessment();

    $response = $this->get(issueLink(assessmentId: $assessment->id));

    $response->assertRedirect('/moj-krov')->assertInertiaFlashMissing('warning');
    $user = User::sole();
    $this->assertAuthenticatedAs($user);
    $roof = $user->roofs()->sole();
    expect($assessment->fresh()->roof_id)->toBe($roof->id);
    Queue::assertPushed(FetchHourlySeries::class, 1);
});

it('saves the roof even when the link is opened in another browser', function (): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);
    $assessment = RoofsFixtures::assessment();
    $url = issueLink(assessmentId: $assessment->id);
    $this->flushSession();

    $response = $this->get($url);

    $response->assertRedirect('/moj-krov')->assertInertiaFlashMissing('warning');
    $user = User::sole();
    $this->assertAuthenticatedAs($user);
    expect($assessment->fresh()->roof_id)->toBe($user->roofs()->sole()->id);
    Queue::assertPushed(FetchHourlySeries::class, 1);
});

it('logs in but warns when the roof cannot be saved', function (Closure $assessmentId): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);

    $response = $this->get(issueLink(assessmentId: $assessmentId()));

    $response->assertRedirect('/moj-krov')
        ->assertInertiaFlash('warning', 'Prijava je uspjela, ali krov iz procjene nije sačuvan. Napravi procjenu ponovo.');
    $user = User::sole();
    $this->assertAuthenticatedAs($user);
    expect($user->roofs()->count())->toBe(0);
    Queue::assertNothingPushed();
})->with([
    'not a uuid' => [fn (): string => 'abc'],
    'unknown assessment' => [fn (): string => '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61'],
    'assessment without an outline' => [fn (): string => RoofsFixtures::assessment(['inputs.polygon' => null])->id],
]);
