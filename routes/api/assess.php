<?php

use App\Http\Controllers\Api\Assessment\AssessController;
use App\Http\Controllers\Api\Assessment\AssessmentPackController;
use App\Http\Controllers\Api\Assessment\SavePlaceController;
use App\Http\Controllers\Api\Assessment\ShowAssessmentController;
use Illuminate\Support\Facades\Route;

Route::post('/assess', AssessController::class)
    ->middleware('throttle:assess')
    ->name('api.assess');

Route::get('/assessments/{assessment}', ShowAssessmentController::class)
    ->whereUuid('assessment')
    ->name('api.assessments.show');

Route::get('/assessments/{assessment}/pack', AssessmentPackController::class)
    ->whereUuid('assessment')
    ->name('api.assessments.pack');

Route::post('/assessments/{assessment}/place', SavePlaceController::class)
    ->whereUuid('assessment')
    ->name('api.assessments.place.save');
