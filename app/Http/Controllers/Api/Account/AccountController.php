<?php

namespace App\Http\Controllers\Api\Account;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * DELETE /api/account (api.account.destroy). Placeholder of phase A; the auth-roofs stream implements it.
 */
class AccountController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
