<?php

namespace App\Http\Controllers\Api\Monitoring;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Monitoring\ForecastReport;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /api/roofs/{roof}/forecast (api.roofs.forecast): the hourly forecast of
 * today and tomorrow for one of my roofs; another user's roof is a 404.
 */
class ForecastController extends Controller
{
    public function __invoke(Request $request, int $roof, ForecastReport $report): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        return response()->json($report->build($user->roofs()->findOrFail($roof)));
    }
}
