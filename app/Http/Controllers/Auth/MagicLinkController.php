<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * Placeholder of phase A; the auth-roofs stream implements it.
 */
class MagicLinkController extends Controller
{
    /**
     * POST /auth/magic-link (auth.magic-link).
     */
    public function store(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }

    /**
     * GET /auth/consume/{token} (auth.consume).
     */
    public function consume(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
