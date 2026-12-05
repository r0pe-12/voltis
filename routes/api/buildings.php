<?php

use App\Http\Controllers\Api\Buildings\BuildingAtController;
use Illuminate\Support\Facades\Route;

Route::get('/buildings/at', BuildingAtController::class)
    ->middleware('throttle:buildings')
    ->name('api.buildings.at');
