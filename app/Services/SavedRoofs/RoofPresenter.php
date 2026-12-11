<?php

namespace App\Services\SavedRoofs;

use App\Models\Assessment;
use App\Models\Roof;
use App\Models\User;
use App\Support\Geo;
use App\Support\Sourced;
use App\Support\Sources;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;
use stdClass;

/**
 * The answers of the roof API: roof.json (detail) and one element of
 * roofs.json (summary). Every measured or computed number is Sourced; tilt
 * and aspect keep the sources the latest assessment gave them, and
 * withSources() adds the `sources` dictionary of every key used.
 *
 * @phpstan-type SourcedValue array{value: mixed, unit?: string, src: string}
 * @phpstan-type RoofDetail array{
 *     id: int,
 *     label: string,
 *     roof_type: string,
 *     building_type: string,
 *     geometry: array<string, mixed>,
 *     centroid: array{float, float},
 *     grid_cell: string,
 *     area_m2: SourcedValue,
 *     tilt_deg: SourcedValue,
 *     aspect_deg: SourcedValue,
 *     kwp: SourcedValue,
 *     connection_kw: float,
 *     phases: int,
 *     has_discount: bool,
 *     forecast_fetched_at: string|null,
 *     satellite_fetched_at: string|null,
 *     created_at: string|null,
 *     assessment: array{id: string, kwh_year: SourcedValue, specific_yield: SourcedValue, fetched_at: string}|null,
 *     calibration: array{k: SourcedValue, computed_at: string|null},
 * }
 * @phpstan-type RoofSummary array{
 *     id: int,
 *     label: string,
 *     roof_type: string,
 *     centroid: array{float, float},
 *     tilt_deg: SourcedValue,
 *     aspect_deg: SourcedValue,
 *     kwp: SourcedValue,
 *     kwh_year: SourcedValue|null,
 *     forecast_fetched_at: string|null,
 *     satellite_fetched_at: string|null,
 *     created_at: string|null,
 * }
 */
final class RoofPresenter
{
    /**
     * Source of a number Voltis measured or derived itself.
     */
    private const string VOLTIS = 'voltis';

    /**
     * The user's roofs with what the answers need: the outline as GeoJSON, the
     * centroid, the calibration and the assessments.
     *
     * @return HasMany<Roof, User>
     */
    public function query(User $user): HasMany
    {
        return $user->roofs()
            ->select('roofs.*')
            ->addSelect(Geo::selectGeoJson('geom', 'geometry_geojson'))
            ->selectRaw('ST_Y(ST_Centroid(geom)) as centroid_lat, ST_X(ST_Centroid(geom)) as centroid_lng')
            ->with(['calibration', 'assessments']);
    }

    /**
     * One roof in the shape of roof.json, without `sources` (see withSources()).
     * The roof must come from query().
     *
     * @return RoofDetail
     */
    public function detail(Roof $roof, int $position): array
    {
        $assessment = $this->latestAssessment($roof);
        $calibration = $roof->calibration;

        return [
            'id' => $roof->id,
            'label' => $this->label($roof, $position),
            'roof_type' => $roof->roof_type,
            'building_type' => $roof->building_type,
            'geometry' => $this->geometry($roof),
            'centroid' => $this->centroid($roof),
            'grid_cell' => $roof->grid_cell,
            'area_m2' => Sourced::of((float) $roof->area_m2, self::VOLTIS, 'm²'),
            'tilt_deg' => Sourced::of((float) $roof->tilt_deg, $this->geometrySource($assessment, 'tilt_deg')),
            'aspect_deg' => Sourced::of((float) $roof->aspect_deg, $this->geometrySource($assessment, 'aspect_deg')),
            'kwp' => Sourced::of((float) $roof->kwp, $this->kwpSource($assessment), 'kWp'),
            'connection_kw' => (float) $roof->connection_kw,
            'phases' => $roof->phases,
            'has_discount' => $roof->has_discount,
            'forecast_fetched_at' => $this->time($roof->forecast_fetched_at),
            'satellite_fetched_at' => $this->time($roof->satellite_fetched_at),
            'created_at' => $this->time($roof->created_at),
            'assessment' => $assessment === null ? null : [
                'id' => $assessment->id,
                'kwh_year' => Sourced::of((float) $assessment->kwh_year, 'pvgis', 'kWh'),
                'specific_yield' => Sourced::of((float) $assessment->specific_yield, 'pvgis', 'kWh/kWp'),
                'fetched_at' => $assessment->fetched_at->toIso8601ZuluString(),
            ],
            'calibration' => [
                'k' => Sourced::of($calibration?->k === null ? null : (float) $calibration->k, self::VOLTIS),
                'computed_at' => $this->time($calibration?->computed_at),
            ],
        ];
    }

    /**
     * One element of roofs.json. The roof must come from query().
     *
     * @return RoofSummary
     */
    public function summary(Roof $roof, int $position): array
    {
        $assessment = $this->latestAssessment($roof);

        return [
            'id' => $roof->id,
            'label' => $this->label($roof, $position),
            'roof_type' => $roof->roof_type,
            'centroid' => $this->centroid($roof),
            'tilt_deg' => Sourced::of((float) $roof->tilt_deg, $this->geometrySource($assessment, 'tilt_deg')),
            'aspect_deg' => Sourced::of((float) $roof->aspect_deg, $this->geometrySource($assessment, 'aspect_deg')),
            'kwp' => Sourced::of((float) $roof->kwp, $this->kwpSource($assessment), 'kWp'),
            'kwh_year' => $assessment === null ? null : Sourced::of((float) $assessment->kwh_year, 'pvgis', 'kWh'),
            'forecast_fetched_at' => $this->time($roof->forecast_fetched_at),
            'satellite_fetched_at' => $this->time($roof->satellite_fetched_at),
            'created_at' => $this->time($roof->created_at),
        ];
    }

    /**
     * The payload plus `sources`: the source of every `src` value found in it
     * (at any depth), each key once, in the order of first use. Without any
     * source (an account with no roofs) `sources` is an empty object, so the
     * JSON stays a dictionary (`{}`) and never becomes a list (`[]`).
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed> the payload with `sources`: array<string, SourceInfo>|stdClass
     */
    public function withSources(array $payload): array
    {
        $keys = [];

        array_walk_recursive($payload, function (mixed $value, int|string $key) use (&$keys): void {
            if ($key === 'src' && is_string($value)) {
                $keys[] = $value;
            }
        });

        $sources = Sources::collect(array_values(array_unique($keys)));

        return [...$payload, 'sources' => $sources === [] ? new stdClass : $sources];
    }

    /**
     * The newest assessment of the roof (by creation time, then by the
     * time-ordered id), or null when the roof was never assessed.
     */
    private function latestAssessment(Roof $roof): ?Assessment
    {
        return $roof->assessments
            ->sortBy([['created_at', 'desc'], ['id', 'desc']])
            ->first();
    }

    private function label(Roof $roof, int $position): string
    {
        return $roof->label ?? "Krov {$position}";
    }

    /**
     * The source of the assessed tilt or aspect (`roof_geometry.<key>.src`);
     * Voltis when there is no assessment or it lacks the key.
     */
    private function geometrySource(?Assessment $assessment, string $key): string
    {
        $src = $assessment === null ? null : data_get($assessment->roof_geometry, "{$key}.src");

        return is_string($src) && $src !== '' ? $src : self::VOLTIS;
    }

    /**
     * kWp the user typed in is theirs, otherwise the rules chose it; a roof
     * without an assessment has Voltis' own value.
     */
    private function kwpSource(?Assessment $assessment): string
    {
        if ($assessment === null) {
            return self::VOLTIS;
        }

        return data_get($assessment->inputs, 'overrides.kwp') !== null ? 'user' : 'rules';
    }

    /**
     * @return array<string, mixed>
     */
    private function geometry(Roof $roof): array
    {
        $geoJson = $roof->getAttribute('geometry_geojson');

        if (! is_string($geoJson)) {
            throw new LogicException('Load roofs through RoofPresenter::query() before presenting them.');
        }

        /** @var array<string, mixed> */
        return json_decode($geoJson, true, 512, JSON_THROW_ON_ERROR);
    }

    /**
     * @return array{float, float} latitude and longitude with five decimals
     */
    private function centroid(Roof $roof): array
    {
        $lat = $roof->getAttribute('centroid_lat');
        $lng = $roof->getAttribute('centroid_lng');

        if (! is_numeric($lat) || ! is_numeric($lng)) {
            throw new LogicException('Load roofs through RoofPresenter::query() before presenting them.');
        }

        return [round((float) $lat, 5), round((float) $lng, 5)];
    }

    private function time(?CarbonImmutable $time): ?string
    {
        return $time?->toIso8601ZuluString();
    }
}
