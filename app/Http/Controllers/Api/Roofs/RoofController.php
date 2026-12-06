<?php

namespace App\Http\Controllers\Api\Roofs;

use App\Http\Controllers\Controller;
use App\Models\Roof;
use App\Models\User;
use App\Services\SavedRoofs\RoofPresenter;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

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
     * POST /api/roofs (api.roofs.store).
     */
    public function store(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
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

        $position = $user->roofs()->where('id', '<=', $model->id)->count();

        return response()->json($presenter->withSources($presenter->detail($model, $position)));
    }

    /**
     * DELETE /api/roofs/{roof} (api.roofs.destroy).
     */
    public function destroy(): JsonResponse
    {
        return response()->json(['message' => 'Nije implementirano'], 501);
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
