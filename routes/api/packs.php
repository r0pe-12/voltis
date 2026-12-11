<?php

use App\Http\Controllers\Api\Packs\DocumentPackController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth')->group(function (): void {
    Route::get('/packs', [DocumentPackController::class, 'index'])->name('api.packs.index');
    Route::post('/packs', [DocumentPackController::class, 'store'])->name('api.packs.store');
    Route::patch('/packs/{pack}', [DocumentPackController::class, 'update'])->name('api.packs.update')
        ->where('pack', '[0-9]{1,18}');
});
