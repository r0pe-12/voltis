<?php

namespace App\Http\Controllers\Api\Roofs;

use App\Http\Controllers\Controller;
use App\Http\Requests\Roofs\StoreRoofRequest;
use App\Models\Roof;
use App\Models\User;
use App\Services\SavedRoofs\RoofFromAssessment;
use App\Services\SavedRoofs\RoofPresenter;
use App\Services\SavedRoofs\UnsavableAssessment;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * The signed-in user's saved roofs. A roof is always looked up through its
 * owner, so somebody else's roof answers 404.
 */
final class RoofController extends Controller
{
    /**
     * GET /api/roofs (api.roofs.index): my roofs by id (roofs.json).
     */
    public function index(Request $request, RoofPresenter $presenter): JsonResponse
    {
        $roofs = $presenter->query($this->user($request))->orderBy('roofs.id')->get();

        return response()->json($presenter->withSources([
            'roofs' => $roofs->map(
                fn (Roof $roof, int $index): array => $presenter->summary($roof, $index + 1),
            )->all(),
        ]));
    }

    /**
     * POST /api/roofs (api.roofs.store): saves the assessment as my roof
     * (roof.json); 201 for a new roof, 200 when I had already saved it.
     */
    public function store(StoreRoofRequest $request, RoofFromAssessment $saver, RoofPresenter $presenter): JsonResponse
    {
        $user = $this->user($request);
        $assessmentId = $request->string('assessment_id')->toString();

        try {
            $saved = $saver->save($user, $assessmentId);
        } catch (UnsavableAssessment $exception) {
            Log::warning('roofs.unsavable_assessment', ['assessment_id' => $assessmentId, 'reason' => $exception->reason]);

            throw ValidationException::withMessages(['assessment_id' => 'Ova procjena ne može da se sačuva kao krov.']);
        }

        $roof = $presenter->query($user)->findOrFail($saved->roof->id);

        return response()->json($this->detail($user, $roof, $presenter), $saved->created ? 201 : 200);
    }

    /**
     * GET /api/roofs/{roof} (api.roofs.show): one of my roofs (roof.json). The
     * route accepts only ids of 1–18 digits, so every id fits a bigint.
     */
    public function show(Request $request, string $roof, RoofPresenter $presenter): JsonResponse
    {
        $user = $this->user($request);
        $model = $presenter->query($user)->findOrFail($roof);

        Gate::authorize('view', $model);

        return response()->json($this->detail($user, $model, $presenter));
    }

    /**
     * DELETE /api/roofs/{roof} (api.roofs.destroy): deletes one of my roofs
     * with its series, production and calibration (cascade); its assessments
     * stay as anonymous ones (roof_id null). The showcase roof is 403.
     */
    public function destroy(Request $request, string $roof): Response
    {
        $model = $this->user($request)->roofs()->findOrFail($roof);

        Gate::authorize('delete', $model);

        $model->delete();

        return response()->noContent();
    }

    /**
     * roof.json of one of my roofs loaded through RoofPresenter::query(); its
     * position (for "Krov {n}") is the number of my roofs up to its id.
     *
     * @return array<string, mixed>
     */
    private function detail(User $user, Roof $roof, RoofPresenter $presenter): array
    {
        $position = $user->roofs()->where('id', '<=', $roof->id)->count();

        return $presenter->withSources($presenter->detail($roof, $position));
    }

    /**
     * The signed-in user; the routes sit behind the `auth` middleware.
     *
     * @throws AuthenticationException without a signed-in user
     */
    private function user(Request $request): User
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        return $user;
    }
}
