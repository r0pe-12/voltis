<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\MagicLinkRequest;
use App\Models\User;
use App\Services\Auth\MagicLinkBroker;
use App\Services\SavedRoofs\RoofFromAssessment;
use App\Services\SavedRoofs\UnsavableAssessment;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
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
     * A link sent from a pending assessment (`?assessment=<uuid>`) also saves
     * that roof, so it works in another browser too; when the roof cannot be
     * saved the sign-in still succeeds, with a warning.
     */
    public function consume(Request $request, string $token, MagicLinkBroker $broker, RoofFromAssessment $saver): Response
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

        $assessmentId = $request->query('assessment');

        if ($assessmentId !== null) {
            $this->savePendingRoof($user, $assessmentId, $saver);
        }

        return redirect()->route('roofs.index');
    }

    /**
     * Saves the roof of the assessment the link was sent from. A failure is
     * logged and shown as a warning; it never undoes the sign-in.
     */
    private function savePendingRoof(User $user, mixed $assessmentId, RoofFromAssessment $saver): void
    {
        try {
            if (! is_string($assessmentId) || ! Str::isUuid($assessmentId)) {
                throw new UnsavableAssessment('The assessment in the sign-in link is not a UUID.');
            }

            $saver->save($user, $assessmentId);
        } catch (ModelNotFoundException|UnsavableAssessment $exception) {
            Log::warning('roofs.save_after_login_failed', [
                'user_id' => $user->id,
                'assessment_id' => is_string($assessmentId) ? Str::limit($assessmentId, 64) : null,
                'reason' => $exception instanceof UnsavableAssessment ? $exception->reason : 'The assessment does not exist.',
            ]);

            Inertia::flash('warning', 'Prijava je uspjela, ali krov iz procjene nije sačuvan. Napravi procjenu ponovo.');
        }
    }
}
