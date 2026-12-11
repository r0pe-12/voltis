<?php

namespace App\Services\Roof;

use App\Exceptions\MissingParameter;
use App\Support\Parameters;

/**
 * Heights of neighbouring buildings, taken only from what the sector scan
 * read from the database (the cached eMapa row and the Overture row) and
 * from the parameters table. eMapa itself is never called (design spec §1
 * item 2, NFR-2).
 *
 * For each building the first rule that gives a height above zero wins:
 *
 * 1. the cached eMapa height → source `emapa`;
 * 2. the Overture height → `overture`;
 * 3. Overture floors × parameter `floor_height` → `overture` and
 *    `param:floor_height`;
 * 4. parameter `assumed_building_height` → `param:assumed_building_height`.
 *
 * When no rule gives a height, the height is unknown and the building is
 * left out; no fallback number is ever made up. A cached eMapa building
 * without an Overture pair has no Overture height or floors, so it takes
 * rule 1 or rule 4.
 */
class NeighborHeights
{
    private const string FLOOR_HEIGHT = 'floor_height';

    private const string ASSUMED_BUILDING_HEIGHT = 'assumed_building_height';

    private const string SOURCE_EMAPA = 'emapa';

    private const string SOURCE_OVERTURE = 'overture';

    /**
     * Prefix of the source key of a value from the parameters table.
     */
    private const string PARAMETER_SOURCE_PREFIX = 'param:';

    public function __construct(private readonly Parameters $parameters) {}

    /**
     * Known heights per building id, in the order the buildings first appear
     * in $hits (a building that reaches several sectors is resolved once),
     * and the sorted unique keys of the sources those heights used.
     *
     * @param  list<SectorHit>  $hits
     * @return array{heights: array<string, float>, sources: list<string>}
     *
     * @throws MissingParameter when `floor_height` or `assumed_building_height` has no row valid today
     */
    public function resolve(array $hits): array
    {
        $floorHeight = $this->parameters->value(self::FLOOR_HEIGHT);
        $assumedHeight = $this->parameters->value(self::ASSUMED_BUILDING_HEIGHT);

        $heights = [];
        $resolved = [];
        $sources = [];

        foreach ($hits as $hit) {
            if (isset($resolved[$hit->buildingId])) {
                continue;
            }

            $resolved[$hit->buildingId] = true;

            $height = $this->heightOf($hit, $floorHeight, $assumedHeight);

            if ($height === null) {
                continue;
            }

            $heights[$hit->buildingId] = $height['height'];

            foreach ($height['sources'] as $source) {
                $sources[$source] = true;
            }
        }

        $sourceKeys = array_keys($sources);
        sort($sourceKeys, SORT_STRING);

        return ['heights' => $heights, 'sources' => $sourceKeys];
    }

    /**
     * Height of one building by the first rule that gives a value above zero.
     *
     * @return array{height: float, sources: list<string>}|null null when the height is unknown
     */
    private function heightOf(SectorHit $hit, ?float $floorHeight, ?float $assumedHeight): ?array
    {
        if ($hit->emapaHeightM !== null && $hit->emapaHeightM > 0.0) {
            return ['height' => $hit->emapaHeightM, 'sources' => [self::SOURCE_EMAPA]];
        }

        if ($hit->heightM !== null && $hit->heightM > 0.0) {
            return ['height' => $hit->heightM, 'sources' => [self::SOURCE_OVERTURE]];
        }

        if ($hit->numFloors !== null && $hit->numFloors > 0 && $floorHeight !== null) {
            $floorsHeight = $hit->numFloors * $floorHeight;

            if ($floorsHeight > 0.0) {
                return [
                    'height' => $floorsHeight,
                    'sources' => [self::SOURCE_OVERTURE, self::PARAMETER_SOURCE_PREFIX.self::FLOOR_HEIGHT],
                ];
            }
        }

        if ($assumedHeight !== null && $assumedHeight > 0.0) {
            return [
                'height' => $assumedHeight,
                'sources' => [self::PARAMETER_SOURCE_PREFIX.self::ASSUMED_BUILDING_HEIGHT],
            ];
        }

        return null;
    }
}
