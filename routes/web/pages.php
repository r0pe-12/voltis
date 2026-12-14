<?php

use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/*
|--------------------------------------------------------------------------
| Inertia Pages
|--------------------------------------------------------------------------
|
| Pages get only their route parameters as props (as strings, without model
| binding) and load their data through the API client.
|
*/

Route::inertia('/', 'landing/index')->name('home');

Route::inertia('/mapa', 'map/index')->name('map');

Route::inertia('/procjena', 'assess/details')->name('assess.details');

Route::get('/procjena/{assessment}', fn (string $assessment): Response => Inertia::render('assess/result', [
    'assessment' => $assessment,
]))->name('assess.result');

Route::inertia('/prijava', 'auth/login')->name('login');

Route::middleware('auth')->group(function (): void {
    Route::inertia('/moj-krov', 'monitoring/index')->name('roofs.index');

    Route::get('/moj-krov/{roof}', fn (string $roof): Response => Inertia::render('monitoring/show', [
        'roof' => $roof,
    ]))->name('roofs.show');

    Route::get('/moj-krov/{roof}/unos', fn (string $roof): Response => Inertia::render('monitoring/production', [
        'roof' => $roof,
    ]))->name('roofs.production');
});

Route::get('/dokumentacija/{assessment}', fn (string $assessment): Response => Inertia::render('pack/index', [
    'assessment' => $assessment,
]))->name('pack');

Route::inertia('/izvori', 'sources/index')->name('sources');

/*
| The exam presentation is a self-contained static page (public/deck). It is
| served here, not from a public/prezentacija directory, because nginx would
| answer a directory of that name with 403 (index index.php).
*/
Route::get('/prezentacija', fn (): BinaryFileResponse => response()->file(
    public_path('deck/index.html'),
    ['Content-Type' => 'text/html; charset=UTF-8'],
))->name('presentation');
