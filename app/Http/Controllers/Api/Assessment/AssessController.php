<?php

namespace App\Http\Controllers\Api\Assessment;

use App\Contracts\AssessmentService;
use App\Http\Controllers\Controller;
use App\Http\Requests\Assessment\AssessRequest;
use App\Services\Assessment\AssessmentMessages;
use App\Services\Assessment\AssessmentPresenter;
use App\Services\Assessment\AssessmentUnavailable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;

/**
 * POST /api/assess (api.assess). When PVGIS does not answer, the newest
 * stored assessment of the same input is served with `stale: true`, else 503
 * with T4.
 */
class AssessController extends Controller
{
    public function __invoke(AssessRequest $request, AssessmentService $service, AssessmentPresenter $presenter): JsonResponse
    {
        try {
            $assessment = $service->assess($request->toAssessInput());
        } catch (AssessmentUnavailable $e) {
            Log::warning('assessment_pvgis_unavailable', ['reason' => $e->getMessage(), 'stale' => $e->lastKnown !== null]);

            if ($e->lastKnown === null) {
                return response()->json(['message' => AssessmentMessages::PVGIS_UNAVAILABLE, 'source' => 'pvgis'], 503);
            }

            return response()->json($presenter->present($e->lastKnown, stale: true), options: AssessmentPresenter::JSON_OPTIONS);
        }

        return response()->json($presenter->present($assessment), options: AssessmentPresenter::JSON_OPTIONS);
    }
}
