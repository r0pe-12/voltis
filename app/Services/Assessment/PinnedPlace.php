<?php

namespace App\Services\Assessment;

use App\Models\Assessment;
use Illuminate\Support\Facades\Cache;

/**
 * Reads and writes the place (Opština, K.O., broj parcele) the person
 * typed on /dokumentacija when eMapa cannot name the parcel. The value is
 * kept in the cache per assessment id, so a redeploy or a failed eMapa
 * call does not erase it. When every field is null the entry is cleared
 * so the pack falls back to eMapa again.
 *
 * @phpstan-type Place array{parcel_no: string|null, cadastral_municipality: string|null, municipality: string|null}
 */
final class PinnedPlace
{
    public const int CACHE_TTL_DAYS = 90;

    /**
     * Cache key for the pinned place of this assessment.
     */
    public static function cacheKey(Assessment $assessment): string
    {
        return 'assessment:'.$assessment->id.':pinned_place';
    }

    /**
     * @return Place|null null when nothing was pinned
     */
    public static function get(Assessment $assessment): ?array
    {
        $cached = Cache::get(self::cacheKey($assessment));

        if (! is_array($cached)) {
            return null;
        }

        $place = [
            'parcel_no' => self::text($cached, 'parcel_no'),
            'cadastral_municipality' => self::text($cached, 'cadastral_municipality'),
            'municipality' => self::text($cached, 'municipality'),
        ];

        return $place === ['parcel_no' => null, 'cadastral_municipality' => null, 'municipality' => null]
            ? null
            : $place;
    }

    public static function save(
        Assessment $assessment,
        ?string $parcelNo,
        ?string $cadastralMunicipality,
        ?string $municipality,
    ): void {
        $place = [
            'parcel_no' => self::clean($parcelNo),
            'cadastral_municipality' => self::clean($cadastralMunicipality),
            'municipality' => self::clean($municipality),
        ];

        if ($place === ['parcel_no' => null, 'cadastral_municipality' => null, 'municipality' => null]) {
            Cache::forget(self::cacheKey($assessment));

            return;
        }

        Cache::put(self::cacheKey($assessment), $place, now()->addDays(self::CACHE_TTL_DAYS));
    }

    /**
     * @param  array<array-key, mixed>  $values
     */
    private static function text(array $values, string $key): ?string
    {
        $value = $values[$key] ?? null;

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    private static function clean(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed === '' ? null : $trimmed;
    }
}
