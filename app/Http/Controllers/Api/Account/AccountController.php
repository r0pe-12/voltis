<?php

namespace App\Http\Controllers\Api\Account;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\SavedRoofs\AccountEraser;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;

/**
 * DELETE /api/account (api.account.destroy): deletes my account with all my
 * roofs and their data, then signs me out. The account that holds the
 * landing page roof cannot be deleted.
 */
final class AccountController extends Controller
{
    public function __invoke(Request $request, AccountEraser $eraser): Response
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        abort_if(
            $user->roofs()->where('is_showcase', true)->exists(),
            403,
            'Nalog koji čuva krov sa naslovne strane se ne može obrisati.',
        );

        $eraser->erase($user);

        // The row is gone: logout() would otherwise cycle the remember token
        // with save(), which inserts the deleted user again.
        $user->setRememberToken(null);
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
