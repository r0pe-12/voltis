<?php

namespace App\Http\Controllers\Api\Roofs;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * Placeholder of phase A; the auth-roofs stream implements it.
 */
class RoofController extends Controller
{
    /**
     * GET /api/roofs (api.roofs.index).
     */
    public function index(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }

    /**
     * POST /api/roofs (api.roofs.store).
     */
    public function store(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }

    /**
     * GET /api/roofs/{roof} (api.roofs.show).
     */
    public function show(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }

    /**
     * DELETE /api/roofs/{roof} (api.roofs.destroy).
     */
    public function destroy(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
