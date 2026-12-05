<?php

use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\MagicLinkController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/magic-link', [MagicLinkController::class, 'store'])
    ->middleware(['throttle:magic-link', 'guest'])
    ->name('auth.magic-link');

Route::get('/auth/consume/{token}', [MagicLinkController::class, 'consume'])
    ->middleware('guest')
    ->name('auth.consume');

Route::post('/auth/logout', LogoutController::class)
    ->middleware('auth')
    ->name('auth.logout');
