<?php

use App\Http\Controllers\Api\Account\AccountController;
use App\Http\Controllers\Api\Roofs\RoofController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth')->group(function (): void {
    Route::post('/roofs', [RoofController::class, 'store'])->name('api.roofs.store');
    Route::get('/roofs/{roof}', [RoofController::class, 'show'])->name('api.roofs.show')->where('roof', '[0-9]{1,18}');
    Route::delete('/roofs/{roof}', [RoofController::class, 'destroy'])->name('api.roofs.destroy')->where('roof', '[0-9]{1,18}');
    Route::get('/roofs', [RoofController::class, 'index'])->name('api.roofs.index');
    Route::delete('/account', AccountController::class)->name('api.account.destroy');
});
