<?php

namespace App\Services\Assessment;

use App\Contracts\Data\AssessInput;
use App\Contracts\Data\RoofAnalysis;
use App\Contracts\HorizonBuilder;
use App\Contracts\PvgisClient;
use App\Contracts\RoofGeometry;
use App\Exceptions\MissingParameter;
use App\Exceptions\SourceUnavailable;
use App\Support\Parameters;
use App\Support\Sourced;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use LogicException;

/**
 * Turns an assessment request into the assessed roof: outline and building
 * (RoofSubjectResolver), area, aspect and centroid (RoofGeometry), tilt,
 * usable area, roof maximum and horizon (HorizonBuilder). Every number
 * carries the source it came from; `user` only what the request sent.
 *
 * - Area: the eMapa cadastral area when known, else the outline area
 *   (2 decimals) with the outline source.
 * - Usable area: area × usable factor (1 decimal); roof maximum: area ×
 *   usable factor × panel Wp/m² ÷ 1000, unrounded for the rules and with
 *   1 decimal for display. The factors come from `overrides` (user) or the
 *   parameters table; a factor without a value gives no number.
 * - Aspect: the sent `aspect_deg`, else the analysis (Overture ridge,
 *   outline or the flat-roof default).
 * - Tilt: the sent `tilt_deg`, else the PVGIS optimum for a flat roof, else
 *   `default_tilt_sloped`.
 * - Horizon: at the centroid, with the roof height (0 when unknown) and the
 *   building the roof is on left out.
 *
 * @phpstan-import-type SourcedValue from AssessedRoof
 */
class RoofAssessor
{
    private const string FLAT_ROOF = 'flat';

    private const string SOURCE_USER = 'user';

    private const string SOURCE_EMAPA = 'emapa';

    private const string SOURCE_PVGIS = 'pvgis';

    private const string PARAMETER_SOURCE_PREFIX = 'param:';

    private const string USABLE_FACTOR = 'usable_factor';

    private const string PANEL_WP_PER_M2 = 'panel_wp_per_m2';

    private const string DEFAULT_TILT_SLOPED = 'default_tilt_sloped';

    private const string UNIT_AREA = 'm²';

    private const string UNIT_POWER = 'kWp';

    private const string UNIT_HEIGHT = 'm';

    private const int AREA_DECIMALS = 2;

    private const int USABLE_AREA_DECIMALS = 1;

    private const int MAX_KWP_DECIMALS = 1;

    private const float WATTS_PER_KILOWATT = 1000.0;

    /**
     * The source of an aspect the request did not send, by
     * RoofAnalysis::$aspectSource.
     *
     * @var array<string, string>
     */
    private const array ASPECT_SOURCES = [
        'roof_direction' => 'overture',
        'oriented_envelope' => 'voltis',
        'flat_default' => 'voltis',
        'emapa' => 'emapa',
        'user' => 'user',
    ];

    public function __construct(
        private readonly RoofSubjectResolver $subjects,
        private readonly RoofGeometry $geometry,
        private readonly HorizonBuilder $horizons,
        private readonly PvgisClient $pvgis,
        private readonly Parameters $parameters,
    ) {}

    /**
     * @throws ValidationException on `polygon` (T3) when the outline cannot be used
     * @throws ModelNotFoundException when `building_id` or `emapa_building_id` is not stored
     * @throws SourceUnavailable when PVGIS does not answer (horizon or optimal angles)
     * @throws MissingParameter when a parameter the roof needs has no row
     */
    public function assess(AssessInput $in): AssessedRoof
    {
        $subject = $this->subjects->resolve($in);
        $analysis = $this->analyze($subject, $in->roofType);

        $areaM2 = $subject->cadastralAreaM2 ?? round($analysis->areaM2, self::AREA_DECIMALS);

        [$usableFactor, $usableFactorSrc] = $this->panelFigure($in, self::USABLE_FACTOR);
        [$panelWpPerM2, $panelWpPerM2Src] = $this->panelFigure($in, self::PANEL_WP_PER_M2);

        $roofMaxKwp = self::roofMaxKwp($areaM2, $usableFactor, $panelWpPerM2);

        $tiltDeg = $this->tilt($in, $analysis);

        $horizon = $this->horizons->build(
            $analysis->centroidLat,
            $analysis->centroidLng,
            $subject->roofHeightM ?? 0.0,
            $subject->excludeBuildingKey,
        );

        return new AssessedRoof(
            subject: $subject,
            analysis: $analysis,
            areaM2: Sourced::of(
                $areaM2,
                $subject->cadastralAreaM2 !== null ? self::SOURCE_EMAPA : $subject->outlineSource,
                self::UNIT_AREA,
            ),
            usableAreaM2: Sourced::of(
                $usableFactor === null ? null : round($areaM2 * $usableFactor, self::USABLE_AREA_DECIMALS),
                $usableFactorSrc,
                self::UNIT_AREA,
            ),
            maxKwp: Sourced::of(
                $roofMaxKwp === null ? null : round($roofMaxKwp, self::MAX_KWP_DECIMALS),
                $panelWpPerM2Src,
                self::UNIT_POWER,
            ),
            roofMaxKwp: $roofMaxKwp,
            aspectDeg: self::aspect($in, $analysis),
            tiltDeg: $tiltDeg,
            roofHeightM: self::roofHeight($subject),
            horizon: $horizon,
        );
    }

    /**
     * @throws ValidationException on `polygon` (T3) when RoofGeometry refuses the outline
     */
    private function analyze(RoofSubject $subject, string $roofType): RoofAnalysis
    {
        try {
            return $this->geometry->analyze($subject->polygon, $roofType, $subject->roofDirectionDeg);
        } catch (InvalidArgumentException) {
            throw ValidationException::withMessages(['polygon' => [AssessmentMessages::INVALID_OUTLINE]]);
        }
    }

    /**
     * A panel figure and its source: the request override (`user`) when it
     * is sent, else the parameter (null while it has no value).
     *
     * @param  'usable_factor'|'panel_wp_per_m2'  $key
     * @return array{0: float|null, 1: string}
     *
     * @throws MissingParameter
     */
    private function panelFigure(AssessInput $in, string $key): array
    {
        $override = $in->overrides[$key];

        if ($override !== null) {
            return [$override, self::SOURCE_USER];
        }

        return [$this->parameters->value($key), self::PARAMETER_SOURCE_PREFIX.$key];
    }

    /**
     * Area × usable factor × panel Wp/m² ÷ 1000, unrounded; null when a
     * factor has no value or the result is not a finite number above 0, so
     * the rules never get 0 kWp.
     */
    private static function roofMaxKwp(float $areaM2, ?float $usableFactor, ?float $panelWpPerM2): ?float
    {
        if ($usableFactor === null || $panelWpPerM2 === null) {
            return null;
        }

        $roofMaxKwp = $areaM2 * $usableFactor * $panelWpPerM2 / self::WATTS_PER_KILOWATT;

        return is_finite($roofMaxKwp) && $roofMaxKwp > 0.0 ? $roofMaxKwp : null;
    }

    /**
     * @return SourcedValue
     */
    private static function aspect(AssessInput $in, RoofAnalysis $analysis): array
    {
        if ($in->aspectDeg !== null) {
            return Sourced::of($in->aspectDeg, self::SOURCE_USER);
        }

        $source = self::ASPECT_SOURCES[$analysis->aspectSource]
            ?? throw new LogicException("Unknown aspect source [{$analysis->aspectSource}] of the roof analysis.");

        return Sourced::of($analysis->aspectDeg, $source);
    }

    /**
     * @return SourcedValue
     *
     * @throws SourceUnavailable when PVGIS does not give the optimal angles of a flat roof
     * @throws MissingParameter
     */
    private function tilt(AssessInput $in, RoofAnalysis $analysis): array
    {
        if ($in->tiltDeg !== null) {
            return Sourced::of($in->tiltDeg, self::SOURCE_USER);
        }

        if ($in->roofType === self::FLAT_ROOF) {
            return Sourced::of(
                $this->pvgis->optimalAngles($analysis->centroidLat, $analysis->centroidLng)->tiltDeg,
                self::SOURCE_PVGIS,
            );
        }

        return Sourced::of(
            $this->parameters->value(self::DEFAULT_TILT_SLOPED),
            self::PARAMETER_SOURCE_PREFIX.self::DEFAULT_TILT_SLOPED,
        );
    }

    /**
     * @return SourcedValue|null
     */
    private static function roofHeight(RoofSubject $subject): ?array
    {
        if ($subject->roofHeightM === null) {
            return null;
        }

        if ($subject->roofHeightSrc === null) {
            throw new LogicException('The roof subject has a height without a source.');
        }

        return Sourced::of($subject->roofHeightM, $subject->roofHeightSrc, self::UNIT_HEIGHT);
    }
}
