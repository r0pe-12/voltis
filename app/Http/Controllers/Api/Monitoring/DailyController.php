<?php

namespace App\Http\Controllers\Api\Monitoring;

use App\Http\Controllers\Controller;
use App\Http\Requests\Monitoring\DailyRequest;
use App\Models\User;
use App\Services\Monitoring\DailyReport;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/roofs/{roof}/daily (api.roofs.daily): expected, measured and actual
 * production per local day of one of my roofs with its calibration summary;
 * another user's roof is a 404.
 */
class DailyController extends Controller
{
    public function __invoke(DailyRequest $request, int $roof, DailyReport $report): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        [$fromDay, $toDay] = $request->range();

        return response()->json($report->build($user->roofs()->findOrFail($roof), $fromDay, $toDay));
    }
}
