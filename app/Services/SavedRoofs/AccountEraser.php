<?php

namespace App\Services\SavedRoofs;

use App\Models\Assessment;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Deletes an account with everything it holds (SPEC §14): the assessments
 * of its roofs (they hold the location and the consumption), then the user,
 * whose roofs, series, production, calibrations, packs and sign-in tokens go
 * with it by the schema's cascades.
 */
final class AccountEraser
{
    public function erase(User $user): void
    {
        DB::transaction(function () use ($user): void {
            Assessment::query()->whereIn('roof_id', $user->roofs()->select('id'))->delete();
            $user->delete();
        });
    }
}
