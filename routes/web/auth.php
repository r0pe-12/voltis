<?php

use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\MagicLinkController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/magic-link', [MagicLinkController::class, 'store'])
    ->middleware(['throttle:magic-link', 'guest'])
    ->name('auth.magic-link');

// Any token text reaches the controller (also a cut link or encoded slashes),
// so every link that is not valid ends on /prijava with a message, not on a 404.
Route::get('/auth/consume/{token}', [MagicLinkController::class, 'consume'])
    ->middleware('guest')
    ->where('token', '.+')
    ->name('auth.consume');

Route::post('/auth/logout', LogoutController::class)
    ->middleware('auth')
    ->name('auth.logout');
