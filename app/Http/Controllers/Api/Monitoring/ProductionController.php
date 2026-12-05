<?php

namespace App\Http\Controllers\Api\Monitoring;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * POST /api/roofs/{roof}/production (api.roofs.production). Placeholder of phase A; the monitoring-api stream implements it.
 */
class ProductionController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
