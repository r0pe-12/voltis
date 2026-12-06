<?php

namespace App\Http\Controllers\Api\Sources;

use App\Http\Controllers\Controller;
use App\Support\Parameters;
use App\Support\ParameterValue;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/parameters (api.parameters): every parameter with the value valid
 * today and its source, one item per key, sorted by key. Public, no throttle.
 */
class ParametersController extends Controller
{
    public function __invoke(Parameters $parameters): JsonResponse
    {
        return response()->json([
            'parameters' => $parameters->all()
                ->map(fn (ParameterValue $parameter): array => [
                    'key' => $parameter->key,
                    'value' => $parameter->value,
                    'unit' => $parameter->unit,
                    'valid_from' => $parameter->validFrom,
                    'valid_to' => $parameter->validTo,
                    'source' => $parameter->toSourceInfo(),
                ])
                ->values()
                ->all(),
        ]);
    }
}
