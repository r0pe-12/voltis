<?php

use App\Http\Controllers\Api\Monitoring\DailyController;
use App\Http\Controllers\Api\Monitoring\ForecastController;
use App\Http\Controllers\Api\Monitoring\ProductionController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth')->group(function (): void {
    Route::get('/roofs/{roof}/forecast', ForecastController::class)->whereNumber('roof')->name('api.roofs.forecast');
    Route::get('/roofs/{roof}/daily', DailyController::class)->whereNumber('roof')->name('api.roofs.daily');
    Route::post('/roofs/{roof}/production', ProductionController::class)->whereNumber('roof')->name('api.roofs.production');
});
