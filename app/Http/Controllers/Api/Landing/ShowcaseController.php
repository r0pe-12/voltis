<?php

namespace App\Http\Controllers\Api\Landing;

use App\Http\Controllers\Controller;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

/**
 * GET /api/public/showcase (api.public.showcase): the showcase roof of the landing page.
 */
class ShowcaseController extends Controller
{
    private const string CACHE_KEY = 'landing.showcase';

    private const int CACHE_MINUTES = 15;

    public function __invoke(ShowcaseData $data): JsonResponse
    {
        // A missing showcase roof (null) is never served from the cache: remember() treats it as a miss.
        $showcase = Cache::remember(
            self::CACHE_KEY,
            now()->addMinutes(self::CACHE_MINUTES),
            fn (): ?array => $data->build(CarbonImmutable::now()),
        );

        if ($showcase === null) {
            return response()->json(['message' => 'Primjer krova trenutno nije dostupan.'], 404);
        }

        return response()->json($showcase);
    }
}
