<?php

namespace App\Services\Assessment;

use App\Contracts\Data\EmapaParcel;
use App\Contracts\EmapaClient;
use App\Models\Assessment;
use App\Models\Parcel;
use App\Support\Geo;
use App\Support\Parameters;
use App\Support\Sourced;
use Illuminate\Support\Facades\DB;

/**
 * The technical fields of an assessment for the CEDIS forms, the contract
 * `pack.json`. Nothing personal: the user fills those in the browser.
 *
 * Parcel, cadastral municipality and municipality come from the place the
 * person pinned by hand on /dokumentacija (src=user), else from the cached
 * parcel under the centroid (lowest id), else from the eMapa building of the
 * request or the one under the centroid, else from eMapa asked live for a
 * point on the roof (Montenegro only; the parcel is then cached), else they
 * are left to the user. When eMapa refuses or times out the fields stay empty.
 *
 * @phpstan-type Place array{parcel_no: string|null, cadastral_municipality: string|null, municipality: string|null}
 */
class PackPresenter
{
    private const string CEDIS_DECISION_DAYS = 'cedis_decision_days';

    private const string CONTAINS_CENTROID = 'ST_Contains(geom, ST_SetSRID(ST_MakePoint(?, ?), 4326))';

    /**
     * @var list<string>
     */
    private const array PLACE_COLUMNS = ['parcel_no', 'cadastral_municipality', 'municipality'];

    public function __construct(
        private readonly Parameters $parameters,
        private readonly EmapaClient $emapa,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function present(Assessment $assessment): array
    {
        $lat = round((float) $assessment->lat, 6);
        $lng = round((float) $assessment->lng, 6);
        $pinned = PinnedPlace::get($assessment);
        $place = $pinned ?? $this->place($assessment, $lat, $lng);
        $knownSrc = $pinned === null ? 'emapa' : 'user';

        $pack = [
            'assessment_id' => $assessment->id,
            'eligible' => $assessment->rules_fired['pack_eligible'],
            'regime' => $assessment->rules_fired['regime'],
            'building_type' => $assessment->inputs['building_type'],
            'location' => self::placeField($place['municipality'], $knownSrc),
            'parcel_no' => self::placeField($place['parcel_no'], $knownSrc),
            'cadastral_municipality' => self::placeField($place['cadastral_municipality'], $knownSrc),
            'centroid' => [$lat, $lng],
            'in_montenegro' => $assessment->in_montenegro,
            'installed_kw' => Sourced::of($assessment->rules_fired['kwp'], AssessmentPresenter::powerSource($assessment), 'kW'),
            'connection_kw' => Sourced::of($assessment->inputs['connection_kw'], 'user', 'kW'),
            'phases' => $assessment->inputs['phases'],
            'kwh_year' => Sourced::of(round((float) $assessment->kwh_year), 'pvgis', 'kWh'),
            'kwh_month' => Sourced::of(AssessmentPresenter::kwhMonth($assessment), 'pvgis', 'kWh'),
            'cedis_decision_days' => Sourced::of(
                $this->parameters->value(self::CEDIS_DECISION_DAYS),
                'param:'.self::CEDIS_DECISION_DAYS,
                'days',
            ),
            'assessed_at' => $assessment->fetched_at->toIso8601ZuluString(),
        ];

        $srcKeys = [];

        foreach ($pack as $value) {
            if (is_array($value) && isset($value['src']) && is_string($value['src'])) {
                $srcKeys[] = $value['src'];
            }
        }

        return [...$pack, 'sources' => AssessmentPresenter::sources(array_values(array_unique($srcKeys)), $assessment)];
    }

    /**
     * @return Place
     */
    private function place(Assessment $assessment, float $lat, float $lng): array
    {
        $parcel = DB::table('parcels')
            ->select(self::PLACE_COLUMNS)
            ->whereRaw(self::CONTAINS_CENTROID, [$lng, $lat])
            ->orderBy('id')
            ->first();

        $emapaBuildingId = $assessment->inputs['emapa_building_id'] ?? null;

        $building = $parcel ?? DB::table('buildings_emapa')
            ->select(self::PLACE_COLUMNS)
            ->when(
                $emapaBuildingId !== null,
                fn ($query) => $query->where('id', $emapaBuildingId),
                fn ($query) => $query->whereRaw(self::CONTAINS_CENTROID, [$lng, $lat])->orderBy('id'),
            )
            ->first();

        if ($building === null && $assessment->in_montenegro) {
            $live = $this->liveParcel($assessment, $lat, $lng);

            if ($live !== null) {
                return [
                    'parcel_no' => $live->parcelNo,
                    'cadastral_municipality' => $live->cadastralMunicipality,
                    'municipality' => $live->municipality,
                ];
            }
        }

        return [
            'parcel_no' => $building?->parcel_no,
            'cadastral_municipality' => $building?->cadastral_municipality,
            'municipality' => $building?->municipality,
        ];
    }

    /**
     * The eMapa parcel under a point on the roof, kept in `parcels`; null
     * when eMapa has none or does not answer.
     */
    private function liveParcel(Assessment $assessment, float $lat, float $lng): ?EmapaParcel
    {
        [$pointLat, $pointLng] = $this->pointOnRoof($assessment) ?? [$lat, $lng];
        $parcel = $this->emapa->parcelAt($pointLat, $pointLng);

        if ($parcel !== null) {
            Parcel::remember($parcel);
        }

        return $parcel;
    }

    /**
     * A point surely inside the roof outline (ST_PointOnSurface of the drawn
     * polygon, else of the Overture building), rounded to 6 decimals; null
     * when the assessment names neither.
     *
     * @return array{0: float, 1: float}|null
     */
    private function pointOnRoof(Assessment $assessment): ?array
    {
        $polygon = $assessment->inputs['polygon'] ?? null;
        $buildingId = $assessment->inputs['building_id'] ?? null;

        $geometry = match (true) {
            is_array($polygon) => DB::getQueryGrammar()->getValue(Geo::fromGeoJson($polygon)),
            is_string($buildingId) => '(select geom from buildings where id = '.DB::escape($buildingId).')',
            default => null,
        };

        if ($geometry === null) {
            return null;
        }

        $point = DB::selectOne("select ST_Y(p) as lat, ST_X(p) as lng from (select ST_PointOnSurface({$geometry}) as p) as surface");

        if ($point === null || $point->lat === null || $point->lng === null) {
            return null;
        }

        return [round((float) $point->lat, 6), round((float) $point->lng, 6)];
    }

    /**
     * `knownSrc` is where a filled value came from ('emapa' or 'user'); a
     * null value is always marked 'user' because the person must fill it.
     *
     * @return array{value: mixed, unit?: string, src: string}
     */
    private static function placeField(?string $value, string $knownSrc = 'emapa'): array
    {
        return Sourced::of($value, $value === null ? 'user' : $knownSrc);
    }
}
