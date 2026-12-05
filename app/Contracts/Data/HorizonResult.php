<?php

namespace App\Contracts\Data;

/**
 * The horizon of a roof. Every horizon has 36 elevations in degrees, from
 * north, clockwise, every 10°.
 */
final readonly class HorizonResult
{
    /**
     * @param  list<float>  $terrain36
     * @param  list<float>|null  $buildings36  null when the roof height is unknown
     * @param  list<float>  $combined36
     * @param  list<string>  $sourceKeys  keys of the sources the horizon used (FR-14), e.g. pvgis, overture, emapa, param:assumed_building_height, param:floor_height
     */
    public function __construct(
        public array $terrain36,
        public ?array $buildings36,
        public array $combined36,
        public string $hash,
        public array $sourceKeys = [],
    ) {}
}
