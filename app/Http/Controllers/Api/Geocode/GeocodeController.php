<?php

namespace App\Http\Controllers\Api\Geocode;

use App\Contracts\Data\GeocodeCandidate;
use App\Contracts\Geocoder;
use App\Exceptions\SourceUnavailable;
use App\Http\Controllers\Controller;
use App\Support\Sources;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /api/geocode (api.geocode, throttle:geocode): places matching an
 * address, eMapa first, Nominatim only when nothing is found locally, with
 * the sources of the candidates. An empty list means the address was not
 * found anywhere; when Nominatim does not answer and nothing is local the
 * answer is 503, never an empty list.
 */
class GeocodeController extends Controller
{
    private const string UNAVAILABLE_MESSAGE = 'Pretraga adrese trenutno ne radi. Pokušaj ponovo za minut ili pronađi krov pomjeranjem mape.';

    public function __invoke(Request $request, Geocoder $geocoder): JsonResponse
    {
        /** @var array{q: string} $validated */
        $validated = $request->validate(
            ['q' => ['required', 'string', 'min:3', 'max:200']],
            [],
            ['q' => 'adresa'],
        );

        try {
            $candidates = $geocoder->search($validated['q']);
        } catch (SourceUnavailable) {
            return response()->json(['message' => self::UNAVAILABLE_MESSAGE], 503);
        }

        $sourceKeys = array_values(array_unique(array_map(
            fn (GeocodeCandidate $candidate): string => $candidate->source,
            $candidates,
        )));

        return response()->json([
            'candidates' => array_map(fn (GeocodeCandidate $candidate): array => [
                'label' => $candidate->label,
                'lat' => $candidate->lat,
                'lng' => $candidate->lng,
                'source' => $candidate->source,
            ], $candidates),
            'sources' => (object) Sources::collect($sourceKeys),
        ]);
    }
}
