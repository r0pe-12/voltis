<?php

namespace App\Http\Controllers\Api\Sources;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/parameters (api.parameters). Placeholder of phase A; the geocode-sources stream implements it.
 */
class ParametersController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
