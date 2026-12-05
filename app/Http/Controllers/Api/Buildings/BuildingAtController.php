<?php

namespace App\Http\Controllers\Api\Buildings;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/buildings/at (api.buildings.at). Placeholder of phase A; the buildings-import stream implements it.
 */
class BuildingAtController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
