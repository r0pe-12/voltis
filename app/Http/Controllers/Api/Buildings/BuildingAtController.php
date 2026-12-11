<?php

namespace App\Http\Controllers\Api\Buildings;

use App\Contracts\BuildingRepository;
use App\Http\Controllers\Controller;
use App\Services\Buildings\BuildingAtPayload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /api/buildings/at (api.buildings.at): the building at the clicked point,
 * from eMapa, else from Overture (design spec §5.3, §6.3), or 404. The optional
 * building_id is the Overture id of the building tile under the click.
 */
class BuildingAtController extends Controller
{
    public function __invoke(Request $request, BuildingRepository $buildings): JsonResponse
    {
        $validated = $request->validate(
            [
                'lat' => ['required', 'numeric', 'between:-90,90'],
                'lng' => ['required', 'numeric', 'between:-180,180'],
                'building_id' => ['nullable', 'string', 'max:255'],
            ],
            [],
            [
                'lat' => 'geografska širina',
                'lng' => 'geografska dužina',
                'building_id' => 'zgrada',
            ],
        );

        $building = $buildings->at(
            (float) $validated['lat'],
            (float) $validated['lng'],
            $validated['building_id'] ?? null,
        );

        if ($building === null) {
            return response()->json(['message' => 'Ovdje nema ucrtane zgrade.'], 404);
        }

        return response()->json(BuildingAtPayload::from($building));
    }
}
