<?php

namespace App\Http\Controllers\Api\Assessment;

use App\Http\Controllers\Controller;
use App\Http\Requests\Assessment\SavePlaceRequest;
use App\Models\Assessment;
use App\Services\Assessment\PinnedPlace;
use Illuminate\Http\JsonResponse;

/**
 * POST /api/assessments/{assessment}/place (api.assessments.place.save):
 * stores the Opština, K.O. and parcel number the person typed, so the pack
 * uses them in place of eMapa and the next page visit brings them back.
 * Posting all-blank fields clears the saved values.
 */
class SavePlaceController extends Controller
{
    public function __invoke(SavePlaceRequest $request, Assessment $assessment): JsonResponse
    {
        PinnedPlace::save(
            $assessment,
            parcelNo: $request->input('parcel_no'),
            cadastralMunicipality: $request->input('cadastral_municipality'),
            municipality: $request->input('municipality'),
        );

        return response()->json(['ok' => true]);
    }
}
