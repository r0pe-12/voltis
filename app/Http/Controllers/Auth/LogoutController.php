<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * POST /auth/logout (auth.logout). Placeholder of phase A; the auth-roofs stream implements it.
 */
class LogoutController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
