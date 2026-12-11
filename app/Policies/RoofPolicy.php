<?php

namespace App\Policies;

use App\Models\Roof;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Only the owner sees or deletes a roof; the landing-page roof stays.
 */
final class RoofPolicy
{
    /**
     * Determine whether the user can view the roof.
     */
    public function view(User $user, Roof $roof): bool
    {
        return $roof->user()->is($user);
    }

    /**
     * Determine whether the user can delete the roof: only the owner, and
     * never the showcase roof. Over HTTP somebody else's roof is already 404,
     * because roofs are looked up through their owner.
     */
    public function delete(User $user, Roof $roof): Response
    {
        return $roof->user()->is($user) && ! $roof->is_showcase
            ? Response::allow()
            : Response::deny('Krov sa naslovne strane se ne može obrisati.');
    }
}
