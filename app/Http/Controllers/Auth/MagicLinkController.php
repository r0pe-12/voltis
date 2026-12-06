<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\MagicLinkRequest;
use App\Services\Auth\MagicLinkBroker;
use Illuminate\Http\JsonResponse;

/**
 * Sign-in by a one-time link sent to the email address.
 */
class MagicLinkController extends Controller
{
    /**
     * POST /auth/magic-link (auth.magic-link). The answer is the same for a
     * known and a new email.
     */
    public function store(MagicLinkRequest $request, MagicLinkBroker $broker): JsonResponse
    {
        $input = $request->safe();
        $email = $input->string('email')->toString();
        $assessmentId = $input->filled('assessment_id') ? $input->string('assessment_id')->toString() : null;

        $expiresAt = $broker->send($email, $assessmentId);

        return response()->json([
            'message' => "Poslali smo link za prijavu na {$email}.",
            'email' => $email,
            'expires_at' => $expiresAt->utc()->toIso8601ZuluString(),
        ]);
    }

    /**
     * GET /auth/consume/{token} (auth.consume). Still the placeholder of phase A.
     */
    public function consume(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
    }
}
