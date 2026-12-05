<?php

namespace App\Support;

use App\Exceptions\MissingParameter;

/**
 * How much a 30° roof facing a given side yields compared to the optimal
 * orientation, from the orientation_yield_* parameters (PVGIS, SPEC §6.1).
 */
class OrientationFactor
{
    private const OPTIMUM_KEY = 'orientation_yield_optimum';

    /**
     * Aspect of every yield point, from north through east, south and west
     * back to north.
     *
     * @var list<array{0: float, 1: string}>
     */
    private const POINTS = [
        [-180.0, 'orientation_yield_north_30'],
        [-90.0, 'orientation_yield_east_30'],
        [-45.0, 'orientation_yield_southeast_30'],
        [0.0, 'orientation_yield_south_30'],
        [45.0, 'orientation_yield_southwest_30'],
        [90.0, 'orientation_yield_west_30'],
        [180.0, 'orientation_yield_north_30'],
    ];

    public function __construct(private Parameters $parameters) {}

    /**
     * Yield of the aspect, interpolated linearly between the points and
     * divided by the optimum; null while any of these values is not known.
     *
     * @throws MissingParameter when one of the keys has no valid row
     */
    public function forAspect(float $aspectDeg): ?float
    {
        $yields = $this->yields();

        return $yields === null ? null : $this->interpolate($yields, $aspectDeg);
    }

    /**
     * Factor of the better slope of a gable roof whose slopes face the
     * compass bearings ridge - 90 and ridge + 90.
     *
     * @throws MissingParameter when one of the keys has no valid row
     */
    public function forRidge(float $ridgeBearingDeg): ?float
    {
        $yields = $this->yields();

        if ($yields === null) {
            return null;
        }

        return max(
            $this->interpolate($yields, Aspect::fromCompass($ridgeBearingDeg - 90.0)),
            $this->interpolate($yields, Aspect::fromCompass($ridgeBearingDeg + 90.0)),
        );
    }

    /**
     * The optimum and the yield of every point, valid today, read in one go.
     *
     * @return array{optimum: float, points: list<float>}|null
     *
     * @throws MissingParameter
     */
    private function yields(): ?array
    {
        $parameters = $this->parameters->all()->keyBy('key');

        $valueOf = function (string $key) use ($parameters): ?float {
            $parameter = $parameters->get($key) ?? throw new MissingParameter($key);

            return $parameter->value;
        };

        $optimum = $valueOf(self::OPTIMUM_KEY);
        $points = array_map(fn (array $point): ?float => $valueOf($point[1]), self::POINTS);

        if ($optimum === null || in_array(null, $points, true)) {
            return null;
        }

        return ['optimum' => $optimum, 'points' => $points];
    }

    /**
     * @param  array{optimum: float, points: list<float>}  $yields
     */
    private function interpolate(array $yields, float $aspectDeg): float
    {
        $aspect = Aspect::fromCompass(Aspect::toCompass($aspectDeg));

        $upper = 1;

        while ($aspect > self::POINTS[$upper][0]) {
            $upper++;
        }

        $yield = $this->between(
            $aspect,
            self::POINTS[$upper - 1][0],
            self::POINTS[$upper][0],
            $yields['points'][$upper - 1],
            $yields['points'][$upper],
        );

        return $yield / $yields['optimum'];
    }

    /**
     * Linear interpolation of the yield at an aspect between two points.
     */
    private function between(float $aspect, float $fromAspect, float $toAspect, float $fromYield, float $toYield): float
    {
        return $fromYield + ($toYield - $fromYield) * ($aspect - $fromAspect) / ($toAspect - $fromAspect);
    }
}
