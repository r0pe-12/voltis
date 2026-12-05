<?php

namespace App\Http\Controllers\Api\Geocode;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/geocode (api.geocode). Placeholder of phase A; the geocode-sources stream implements it.
 */
class GeocodeController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
