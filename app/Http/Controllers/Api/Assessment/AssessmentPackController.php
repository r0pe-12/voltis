<?php

namespace App\Http\Controllers\Api\Assessment;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use App\Services\Assessment\AssessmentPresenter;
use App\Services\Assessment\PackPresenter;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/assessments/{assessment}/pack (api.assessments.pack): the
 * technical fields of the CEDIS forms.
 */
class AssessmentPackController extends Controller
{
    public function __invoke(Assessment $assessment, PackPresenter $presenter): JsonResponse
    {
        return response()->json($presenter->present($assessment), options: AssessmentPresenter::JSON_OPTIONS);
    }
}
