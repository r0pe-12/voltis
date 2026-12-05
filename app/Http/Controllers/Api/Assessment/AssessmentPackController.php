<?php

namespace App\Http\Controllers\Api\Assessment;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/assessments/{assessment}/pack (api.assessments.pack). Placeholder of phase A; the pvgis-assess stream implements it.
 */
class AssessmentPackController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
