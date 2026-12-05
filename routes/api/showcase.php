<?php

use App\Http\Controllers\Api\Landing\ShowcaseController;
use Illuminate\Support\Facades\Route;

Route::get('/public/showcase', ShowcaseController::class)
    ->middleware('throttle:showcase')
    ->name('api.public.showcase');
