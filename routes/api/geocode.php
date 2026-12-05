<?php

use App\Http\Controllers\Api\Geocode\GeocodeController;
use App\Http\Controllers\Api\Sources\ParametersController;
use Illuminate\Support\Facades\Route;

Route::get('/geocode', GeocodeController::class)
    ->middleware('throttle:geocode')
    ->name('api.geocode');

Route::get('/parameters', ParametersController::class)
    ->name('api.parameters');
