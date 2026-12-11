<?php

namespace App\Services\Assessment;

use App\Contracts\Data\HorizonResult;
use App\Contracts\Data\RoofAnalysis;

/**
 * The assessed roof: its subject, the PostGIS analysis, every number of the
 * `roof` block with its source, the unrounded roof maximum for the rules and
 * the horizon.
 *
 * @phpstan-type SourcedValue array{value: mixed, unit?: string, src: string}
 * @phpstan-type RoofBlock array{area_m2: SourcedValue, usable_area_m2: SourcedValue, max_kwp: SourcedValue, aspect_deg: SourcedValue, tilt_deg: SourcedValue, centroid: array{0: float, 1: float}, in_montenegro: bool, roof_height_m: SourcedValue|null, aspect_method: string}
 */
final readonly class AssessedRoof
{
    /**
     * @param  SourcedValue  $areaM2  m², the cadastral area or the area of the outline
     * @param  SourcedValue  $usableAreaM2  m², 1 decimal; value null when the usable factor has no value
     * @param  SourcedValue  $maxKwp  kWp, 1 decimal, for display; value null when $roofMaxKwp is null
     * @param  float|null  $roofMaxKwp  unrounded area × usable factor × panel Wp/m² ÷ 1000 for the rules; null when a factor has no value or the result is not above 0
     * @param  SourcedValue  $aspectDeg  PVGIS convention (0 = south, −90 = east, 90 = west)
     * @param  SourcedValue  $tiltDeg  degrees from horizontal
     * @param  SourcedValue|null  $roofHeightM  m; null when the height is not known
     */
    public function __construct(
        public RoofSubject $subject,
        public RoofAnalysis $analysis,
        public array $areaM2,
        public array $usableAreaM2,
        public array $maxKwp,
        public ?float $roofMaxKwp,
        public array $aspectDeg,
        public array $tiltDeg,
        public ?array $roofHeightM,
        public HorizonResult $horizon,
    ) {}

    /**
     * The `roof_geometry` column without `horizon_source_keys`: the `roof`
     * block of the response, the roof height and the aspect method.
     *
     * @return RoofBlock
     */
    public function roofBlock(): array
    {
        return [
            'area_m2' => $this->areaM2,
            'usable_area_m2' => $this->usableAreaM2,
            'max_kwp' => $this->maxKwp,
            'aspect_deg' => $this->aspectDeg,
            'tilt_deg' => $this->tiltDeg,
            'centroid' => [$this->analysis->centroidLat, $this->analysis->centroidLng],
            'in_montenegro' => $this->analysis->inMontenegro,
            'roof_height_m' => $this->roofHeightM,
            'aspect_method' => $this->analysis->aspectSource,
        ];
    }
}
