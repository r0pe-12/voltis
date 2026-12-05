<?php

namespace App\Http\Controllers\Api\Packs;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * Placeholder of phase A; the cedis-pack stream implements it.
 */
class DocumentPackController extends Controller
{
    /**
     * GET /api/packs (api.packs.index).
     */
    public function index(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }

    /**
     * POST /api/packs (api.packs.store).
     */
    public function store(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }

    /**
     * PATCH /api/packs/{pack} (api.packs.update).
     */
    public function update(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
