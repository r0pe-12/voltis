<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\MagicLinkRequest;
use App\Services\Auth\MagicLinkBroker;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sign-in by a one-time link sent to the email address.
 */
final class MagicLinkController extends Controller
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
     * GET /auth/consume/{token} (auth.consume). Signs in once and goes to Moj
     * krov; a link that is no longer valid goes back to /prijava with a message.
     * A HEAD request (mail scanners checking links) leaves the link unused.
     */
    public function consume(Request $request, string $token, MagicLinkBroker $broker): Response
    {
        if ($request->isMethod('HEAD')) {
            return response('', 200);
        }

        $user = $broker->consume($token);

        if ($user === null) {
            Inertia::flash('error', 'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.');

            return redirect()->route('login');
        }

        Auth::guard('web')->login($user, remember: true);
        $request->session()->regenerate();

        return redirect()->route('roofs.index');
    }
}
