<?php

namespace App\Http\Controllers\Api\Monitoring;

use App\Http\Controllers\Controller;
use App\Http\Requests\Monitoring\ProductionRequest;
use App\Models\User;
use App\Services\Monitoring\ProductionImport;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

/**
 * POST /api/roofs/{roof}/production (api.roofs.production): previews a CSV or
 * one manual day of actual production for one of my roofs, and writes the new
 * and replaced days when `dry_run` is false; another user's roof is a 404.
 */
class ProductionController extends Controller
{
    public function __invoke(ProductionRequest $request, int $roof, ProductionImport $import): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        $model = $user->roofs()->findOrFail($roof);
        $preview = $request->filled('csv')
            ? $import->fromCsv($model, (string) $request->string('csv'))
            : $import->fromDay($model, (string) $request->string('day'), $request->float('kwh'));
        $dryRun = $request->isDryRun();

        return response()->json($preview->toArray($dryRun, $dryRun ? 0 : $import->write($model, $preview)));
    }
}
