<?php

namespace App\Console\Commands\Emapa;

use App\Services\Sources\Emapa\HttpEmapaClient;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

/**
 * Stores or clears the eMapa browser cookies (cf_clearance, ek_human,
 * optional extras) in the cache, so HttpEmapaClient can carry them past
 * Cloudflare without a redeploy. Values live under
 * HttpEmapaClient::COOKIES_KEY and override the env fallback until TTL or
 * a `--forget` call clears them.
 */
#[Signature('voltis:emapa-cookies
    {--cf-clearance= : Vrijednost kolacica cf_clearance iz pregledaca}
    {--ek-human= : Vrijednost kolacica ek_human iz pregledaca}
    {--extra= : Dodatni kolacici, oblik "name=value; name=value"}
    {--ttl=7 : Kolko dana kes drzi kolacice (0 = zauvijek do brisanja)}
    {--forget : Obrisi ranije sacuvane kolacice i pauzu eMape}
    {--show : Prikazi trenutne vrijednosti iz kesa (bez ispisa punih vrijednosti)}')]
#[Description('Postavlja ili brise eMapa cf_clearance/ek_human kolacice koje klijent nosi svakom zahtjevu')]
class EmapaCookiesCommand extends Command
{
    public function handle(): int
    {
        if ($this->option('forget')) {
            Cache::forget(HttpEmapaClient::COOKIES_KEY);
            Cache::forget(HttpEmapaClient::PAUSE_KEY);
            $this->components->info('Obrisani sacuvani eMapa kolacici i pauza.');

            return self::SUCCESS;
        }

        if ($this->option('show')) {
            $this->describe(Cache::get(HttpEmapaClient::COOKIES_KEY));

            return self::SUCCESS;
        }

        $values = array_filter([
            'cf_clearance' => $this->trimmed('cf-clearance'),
            'ek_human' => $this->trimmed('ek-human'),
            'extra' => $this->trimmed('extra'),
        ], static fn (?string $value): bool => $value !== null);

        if ($values === []) {
            $this->components->error('Nista nije postavljeno; daj --cf-clearance, --ek-human, --extra ili --forget.');

            return self::INVALID;
        }

        $days = max(0, (int) $this->option('ttl'));

        if ($days === 0) {
            Cache::forever(HttpEmapaClient::COOKIES_KEY, $values);
        } else {
            Cache::put(HttpEmapaClient::COOKIES_KEY, $values, now()->addDays($days));
        }

        Cache::forget(HttpEmapaClient::PAUSE_KEY);

        $names = implode(', ', array_keys($values));
        $expires = $days === 0 ? 'bez isteka' : "istice za {$days} dan(a)";
        $this->components->info("Sacuvani eMapa kolacici ({$names}); {$expires}. Pauza eMape obrisana.");

        return self::SUCCESS;
    }

    /**
     * Prints the names and the lengths of the stored cookies without
     * revealing the raw tokens.
     *
     * @param  mixed  $stored
     */
    private function describe($stored): void
    {
        if (! is_array($stored) || $stored === []) {
            $this->components->info('Nema sacuvanih kolacica u kesu; koriste se env vrijednosti.');

            return;
        }

        foreach ($stored as $name => $value) {
            $length = is_string($value) ? strlen($value) : 0;
            $this->components->info("{$name}: {$length} znakova");
        }
    }

    private function trimmed(string $option): ?string
    {
        $value = $this->option($option);

        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        return trim($value);
    }
}
