<?php

namespace App\Services\Auth;

use App\Mail\MagicLinkMail;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Issues one-time sign-in links. The plain token exists only in the emailed
 * link; the database keeps its SHA-256 hash.
 */
final class MagicLinkBroker
{
    /**
     * How long a sign-in link stays valid.
     */
    public const int TTL_MINUTES = 15;

    /**
     * The value stored in magic_link_tokens.token_hash for a plain token.
     */
    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }

    /**
     * Creates the account on first use, stores a new token and queues the email
     * with the sign-in link; returns when the link expires.
     *
     * @param  string  $email  already trimmed and lowercased
     * @param  string|null  $assessmentId  assessment to save as a roof after sign-in
     */
    public function send(string $email, ?string $assessmentId): CarbonImmutable
    {
        $user = User::query()->createOrFirst(['email' => $email]);

        $token = Str::random(64);
        $now = CarbonImmutable::now();
        $expiresAt = $now->addMinutes(self::TTL_MINUTES);

        DB::table('magic_link_tokens')->insert([
            'user_id' => $user->id,
            'token_hash' => self::hash($token),
            'expires_at' => $expiresAt,
            'used_at' => null,
            'created_at' => $now,
        ]);

        Mail::to($email)->queue(new MagicLinkMail($this->consumeUrl($token, $assessmentId)));

        return $expiresAt;
    }

    /**
     * The absolute auth.consume link. Its origin is APP_URL, never the request's
     * Host header: a forged Host would otherwise mail the victim a valid token
     * on an attacker's domain (host-header poisoning).
     */
    private function consumeUrl(string $token, ?string $assessmentId): string
    {
        $path = route('auth.consume', ['token' => $token] + (filled($assessmentId) ? ['assessment' => $assessmentId] : []), absolute: false);

        return rtrim(config()->string('app.url'), '/').$path;
    }
}
