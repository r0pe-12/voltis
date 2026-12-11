<?php

namespace App\Http\Controllers\Api\Assessment;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use App\Services\Assessment\AssessmentPresenter;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/assessments/{assessment} (api.assessments.show): a stored
 * assessment in the shape of `assess.json`.
 */
class ShowAssessmentController extends Controller
{
    public function __invoke(Assessment $assessment, AssessmentPresenter $presenter): JsonResponse
    {
        return response()->json($presenter->present($assessment), options: AssessmentPresenter::JSON_OPTIONS);
    }
}
