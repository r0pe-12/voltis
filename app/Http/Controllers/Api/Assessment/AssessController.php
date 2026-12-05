<?php

namespace App\Http\Controllers\Api\Assessment;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * POST /api/assess (api.assess). Placeholder of phase A; the pvgis-assess stream implements it.
 */
class AssessController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
