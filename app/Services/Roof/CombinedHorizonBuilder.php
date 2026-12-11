<?php

namespace App\Services\Roof;

use App\Contracts\Data\HorizonResult;
use App\Contracts\HorizonBuilder;
use App\Contracts\PvgisClient;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Support\Horizon;
use App\Support\Parameters;
use InvalidArgumentException;

/**
 * The horizon of a roof: the PVGIS terrain horizon and the horizon of the
 * neighbouring buildings, combined direction by direction and hashed.
 *
 * Neighbours come only from the database (Overture `buildings` and the cached
 * `buildings_emapa` rows, see NeighborSectors) and their heights from
 * NeighborHeights; eMapa itself is never called (design spec §1 item 2,
 * NFR-2). When the roof height, the search radius or the building data is
 * unknown, the buildings horizon is null and the terrain stands alone: no
 * neighbour and no number is made up.
 */
class CombinedHorizonBuilder implements HorizonBuilder
{
    /**
     * Width of one horizon direction: 36 values from north, one every 10°
     * (design spec §4).
     */
    private const int SECTOR_STEP_DEG = 10;

    private const int DIRECTIONS = 36;

    /**
     * Horizon angles are kept to one decimal (design spec §4).
     */
    private const int ANGLE_DECIMALS = 1;

    private const string NEIGHBOR_RADIUS = 'neighbor_radius';

    private const string OVERTURE_KEY_PREFIX = 'overture:';

    private const string EMAPA_KEY_PREFIX = 'emapa:';

    private const string SOURCE_PVGIS = 'pvgis';

    /**
     * The set of neighbours rests on the Overture import (its coverage is
     * what makes "no neighbour" a fact), also when the only hit is a cached
     * eMapa building.
     */
    private const string SOURCE_OVERTURE = 'overture';

    /**
     * Prefix of the source key of a value from the parameters table.
     */
    private const string PARAMETER_SOURCE_PREFIX = 'param:';

    public function __construct(
        private readonly PvgisClient $pvgis,
        private readonly NeighborSectors $sectors,
        private readonly NeighborHeights $heights,
        private readonly Parameters $parameters,
    ) {}

    /**
     * @throws InvalidArgumentException when the building key is malformed or the point or roof height is not finite (checked before any call)
     * @throws SourceUnavailable when PVGIS does not answer; the neighbours are then not read
     * @throws MissingParameter when `neighbor_radius`, `floor_height` or `assumed_building_height` has no row valid today
     */
    public function build(float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey): HorizonResult
    {
        if (! is_finite($lat) || ! is_finite($lng) || ! is_finite($roofHeightM)) {
            throw new InvalidArgumentException('The roof point and the roof height must be finite numbers.');
        }

        [$excludeOvertureId, $excludeEmapaId] = $this->parseBuildingKey($excludeBuildingKey);

        $terrain36 = $this->pvgis->horizon($lat, $lng);

        $buildings = $this->buildingsHorizon($lat, $lng, $roofHeightM, $excludeOvertureId, $excludeEmapaId);

        $combined36 = Horizon::combine($terrain36, $buildings['horizon'] ?? null);

        $sourceKeys = array_values(array_unique([self::SOURCE_PVGIS, ...($buildings['sources'] ?? [])]));
        sort($sourceKeys, SORT_STRING);

        return new HorizonResult(
            terrain36: $terrain36,
            buildings36: $buildings['horizon'] ?? null,
            combined36: $combined36,
            hash: Horizon::hash($combined36),
            sourceKeys: $sourceKeys,
        );
    }

    /**
     * `'overture:<non-empty id>'`, `'emapa:<integer>'` or null.
     *
     * @return array{0: string|null, 1: int|null} [Overture id, eMapa id] to leave out
     *
     * @throws InvalidArgumentException for any other key
     */
    private function parseBuildingKey(?string $key): array
    {
        if ($key === null) {
            return [null, null];
        }

        if (str_starts_with($key, self::OVERTURE_KEY_PREFIX)) {
            $overtureId = substr($key, strlen(self::OVERTURE_KEY_PREFIX));

            if ($overtureId !== '') {
                return [$overtureId, null];
            }
        }

        if (str_starts_with($key, self::EMAPA_KEY_PREFIX)) {
            $emapaId = substr($key, strlen(self::EMAPA_KEY_PREFIX));

            // Any decimal integer: an optional sign, then digits; leading zeros are allowed
            // ('emapa:0900010' is building 900010), anything else (spaces, fractions) is not.
            // Leading zeros are dropped first because filter_var refuses them; it still
            // refuses values beyond the integer range, which is the range of the bigint id.
            if (preg_match('/^([+-]?)0*([0-9]+)$/D', $emapaId, $parts) === 1) {
                $parsed = filter_var($parts[1].$parts[2], FILTER_VALIDATE_INT);

                if (is_int($parsed)) {
                    return [null, $parsed];
                }
            }
        }

        throw new InvalidArgumentException("The building key [{$key}] is neither 'overture:<id>' nor 'emapa:<integer>'.");
    }

    /**
     * The buildings horizon and the sources it used, or null when it cannot
     * be known: unknown roof height (0 or less), no usable `neighbor_radius`
     * or no building data at the point.
     *
     * @return array{horizon: list<float>, sources: list<string>}|null
     */
    private function buildingsHorizon(float $lat, float $lng, float $roofHeightM, ?string $excludeOvertureId, ?int $excludeEmapaId): ?array
    {
        if ($roofHeightM <= 0.0) {
            return null;
        }

        $radiusM = $this->parameters->value(self::NEIGHBOR_RADIUS);

        if ($radiusM === null || ! is_finite($radiusM) || $radiusM <= 0.0) {
            return null;
        }

        if (! $this->sectors->hasBuildingData($lat, $lng)) {
            return null;
        }

        $hits = $this->sectors->scan($lat, $lng, $radiusM, $excludeOvertureId, $excludeEmapaId);
        $resolved = $this->heights->resolve($hits);

        // Highest elevation angle per direction index, over the neighbours with a known height.
        $highest = [];

        foreach ($hits as $hit) {
            $height = $resolved['heights'][$hit->buildingId] ?? null;

            if ($height === null) {
                continue;
            }

            $index = intdiv($hit->directionDeg, self::SECTOR_STEP_DEG);
            $angle = rad2deg(atan(($height - $roofHeightM) / $hit->distanceM));
            $highest[$index] = max($highest[$index] ?? $angle, $angle);
        }

        $horizon = [];

        for ($index = 0; $index < self::DIRECTIONS; $index++) {
            // Lower neighbours and empty directions give 0, never a negative angle (+ 0.0 turns -0.0 into 0.0).
            $horizon[] = round(max(0.0, $highest[$index] ?? 0.0), self::ANGLE_DECIMALS) + 0.0;
        }

        return [
            'horizon' => $horizon,
            'sources' => [
                self::SOURCE_OVERTURE,
                self::PARAMETER_SOURCE_PREFIX.self::NEIGHBOR_RADIUS,
                ...$resolved['sources'],
            ],
        ];
    }
}
