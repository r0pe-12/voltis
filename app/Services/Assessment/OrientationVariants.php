<?php

namespace App\Services\Assessment;

use App\Contracts\Data\Recommendation;
use App\Exceptions\MissingParameter;
use App\Support\OrientationFactor;
use App\Support\Sourced;

/**
 * The east and west variants of a roof whose side faces away from south
 * (SPEC §7 R6, `recommendation.variants`): the yearly yield of the same
 * system turned to east (−90°) and to west (90°), scaled from the assessed
 * yield by the orientation_yield_* factors:
 * kWh × factor(side) ÷ factor(current aspect), to whole kWh.
 *
 * @phpstan-type Variant array{side: 'istok'|'zapad', aspect_deg: float, kwh_year: array{value: mixed, unit?: string, src: string}}
 */
class OrientationVariants
{
    private const string ORIENTATION_RULE = 'R6';

    private const float EAST_ASPECT_DEG = -90.0;

    private const float WEST_ASPECT_DEG = 90.0;

    private const string EAST_SOURCE = 'param:orientation_yield_east_30';

    private const string WEST_SOURCE = 'param:orientation_yield_west_30';

    private const string UNIT_ENERGY = 'kWh';

    public function __construct(private readonly OrientationFactor $orientation) {}

    /**
     * Both variants, east first, while rule R6 has fired; an empty list when
     * there is no recommended power, R6 has not fired, a factor has no value
     * (or the current one is not above 0) or a scaled yield is not a finite
     * number.
     *
     * @param  float  $kwhYear  the assessed yearly yield of the recommended power
     * @param  float  $aspectDeg  the assessed aspect (0 = south, −90 = east, 90 = west)
     * @return list<Variant>
     *
     * @throws MissingParameter when an orientation_yield_* key has no valid row
     */
    public function for(Recommendation $rec, float $kwhYear, float $aspectDeg): array
    {
        if ($rec->kwp === null || ! self::orientationRuleFired($rec)) {
            return [];
        }

        $current = $this->orientation->forAspect($aspectDeg);
        $east = $this->orientation->forAspect(self::EAST_ASPECT_DEG);
        $west = $this->orientation->forAspect(self::WEST_ASPECT_DEG);

        if ($current === null || $current <= 0.0 || $east === null || $west === null) {
            return [];
        }

        $eastKwhYear = round($kwhYear * $east / $current);
        $westKwhYear = round($kwhYear * $west / $current);

        if (! is_finite($eastKwhYear) || ! is_finite($westKwhYear)) {
            return [];
        }

        return [
            [
                'side' => 'istok',
                'aspect_deg' => self::EAST_ASPECT_DEG,
                'kwh_year' => Sourced::of($eastKwhYear, self::EAST_SOURCE, self::UNIT_ENERGY),
            ],
            [
                'side' => 'zapad',
                'aspect_deg' => self::WEST_ASPECT_DEG,
                'kwh_year' => Sourced::of($westKwhYear, self::WEST_SOURCE, self::UNIT_ENERGY),
            ],
        ];
    }

    private static function orientationRuleFired(Recommendation $rec): bool
    {
        foreach ($rec->rules as $rule) {
            if ($rule->id === self::ORIENTATION_RULE) {
                return $rule->fired === true;
            }
        }

        return false;
    }
}
