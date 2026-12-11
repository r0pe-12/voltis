<?php

namespace App\Http\Controllers\Api\Packs;

use App\Http\Controllers\Controller;
use App\Http\Requests\Packs\StorePackRequest;
use App\Http\Requests\Packs\UpdatePackRequest;
use App\Models\Assessment;
use App\Models\DocumentPack;
use App\Models\User;
use App\Services\Packs\PackRecordPresenter;
use App\Services\Packs\PackStep;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Progress of the signed-in user through the CEDIS procedure, one record per
 * assessment. Only `assessment_id`, `step_status` and `dates` are stored:
 * personal data of the forms never leaves the browser (SPEC §13).
 */
final class DocumentPackController extends Controller
{
    /**
     * GET /api/packs (api.packs.index): my pack records, newest first (packs.json).
     */
    public function index(Request $request, PackRecordPresenter $presenter): JsonResponse
    {
        $packs = $this->user($request)->documentPacks()
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'packs' => $packs->map(fn (DocumentPack $pack): array => $presenter->present($pack))->all(),
        ]);
    }

    /**
     * POST /api/packs (api.packs.store): my record for the assessment
     * (pack-record.json); 201 for a new record, 200 when it already exists.
     */
    public function store(StorePackRequest $request, PackRecordPresenter $presenter): JsonResponse
    {
        $user = $this->user($request);
        $assessmentId = $request->assessment()->id;

        [$pack, $created] = DB::transaction(function () use ($user, $assessmentId): array {
            Assessment::query()->whereKey($assessmentId)->lockForUpdate()->firstOrFail();

            $existing = $user->documentPacks()->where('assessment_id', $assessmentId)->first();

            if ($existing !== null) {
                return [$existing, false];
            }

            $pack = new DocumentPack;
            $pack->forceFill([
                'user_id' => $user->id,
                'assessment_id' => $assessmentId,
                'step_status' => PackStep::initialStatus(),
                'dates' => PackStep::initialDates(),
            ])->save();

            return [$pack, true];
        });

        return response()->json($presenter->present($pack), $created ? 201 : 200);
    }

    /**
     * PATCH /api/packs/{pack} (api.packs.update): merges the sent steps into
     * my record (pack-record.json); `null` in `dates` clears a date. The route
     * accepts only ids of 1–18 digits, so every id fits a bigint.
     */
    public function update(UpdatePackRequest $request, string $pack, PackRecordPresenter $presenter): JsonResponse
    {
        $model = $this->user($request)->documentPacks()->findOrFail($pack);

        /** @var array{step_status?: array<string, 'todo'|'done'>, dates?: array<string, string|null>} $validated */
        $validated = $request->validated();

        $model->forceFill([
            'step_status' => array_replace($presenter->stepStatus($model->step_status), $validated['step_status'] ?? []),
            'dates' => array_replace($presenter->dates($model->dates), $validated['dates'] ?? []),
        ])->save();

        return response()->json($presenter->present($model));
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
