<?php

namespace App\Services\SavedRoofs;

use App\Jobs\FetchHourlySeries;
use App\Models\Assessment;
use App\Models\Roof;
use App\Models\User;
use App\Support\Geo;
use App\Support\GridCell;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use stdClass;

/**
 * Saves a roof from a stored assessment, never from numbers the browser sends:
 * the inputs, tilt, aspect, kWp and combined horizon of the assessment, and
 * one polygon of its outline (the drawn one, else the Overture building, else
 * the eMapa building). The assessment is locked while it is saved, so the same
 * assessment saved twice by its user is one roof; an assessment that already
 * belongs to somebody else's roof is copied for the new roof, and saved again
 * by the same user it answers with the roof that holds the copy.
 *
 * @phpstan-type RoofValues array{
 *     roof_type: 'flat'|'mono'|'gable',
 *     building_type: 'house'|'apartment_building'|'other',
 *     phases: int|string,
 *     connection_kw: int|float|string,
 *     has_discount: bool|int|string,
 *     building_id?: string|null,
 *     emapa_building_id?: int|string|null,
 *     horizon: list<int|float|string>,
 *     kwp: int|float|string,
 *     tilt_deg: int|float|string,
 *     aspect_deg: int|float|string,
 * }
 * @phpstan-type Outline array{geojson: array<string, mixed>, area_m2: float, centroid_lat: float, centroid_lng: float, surface_lat: float, surface_lng: float}
 */
final class RoofFromAssessment
{
    /**
     * ST_MakeValid parameters, the same as roof-geometry repairs an outline
     * with (App\Services\Roof\PostgisRoofGeometry): the exterior rings are
     * unioned and the holes subtracted.
     */
    private const string MAKE_VALID_PARAMS = 'method=structure';

    /**
     * ST_CollectionExtract type that keeps only polygons.
     */
    private const int POLYGON_TYPE = 3;

    public function __construct(private readonly RoofLabeler $labeler) {}

    /**
     * Saves the assessment as a roof of the user and starts the series fetch
     * for a new roof.
     *
     * @throws ModelNotFoundException<Assessment> for an unknown assessment
     * @throws UnsavableAssessment for an assessment that cannot become a roof
     */
    public function save(User $user, string $assessmentId): SavedRoof
    {
        // An id that is not a UUID would make PostgreSQL reject the uuid comparison.
        if (! Str::isUuid($assessmentId)) {
            throw (new ModelNotFoundException)->setModel(Assessment::class, [$assessmentId]);
        }

        $saved = DB::transaction(function () use ($user, $assessmentId): SavedRoof {
            $assessment = Assessment::query()->whereKey($assessmentId)->lockForUpdate()->firstOrFail();

            $existing = $assessment->roof_id === null ? null : $this->ownRoofOf($user, $assessment);

            if ($existing !== null) {
                return new SavedRoof($existing, false);
            }

            $inputs = $this->inputs($assessment);
            $values = $this->validated($assessment, $inputs);
            $outline = $this->outline($assessment, $inputs);
            $roof = $this->createRoof($user, $values, $outline);

            if ($assessment->roof_id === null) {
                $assessment->roof()->associate($roof)->save();
            } else {
                $assessment->replicate()->roof()->associate($roof)->save();
            }

            return new SavedRoof($roof, true);
        });

        if ($saved->created) {
            FetchHourlySeries::dispatch();
        }

        return $saved;
    }

    /**
     * The user's roof that already holds the saved assessment: its own roof,
     * else (the assessment belongs to somebody else's roof) the user's roof
     * with a copy of it, i.e. an assessment with the same fetched_at,
     * horizon_hash, lat, lng and inputs; of several, the one with the
     * smallest id. The columns are compared in SQL, so no value passes
     * through PHP on the way.
     */
    private function ownRoofOf(User $user, Assessment $assessment): ?Roof
    {
        $roof = $user->roofs()->find($assessment->roof_id);

        if ($roof !== null) {
            return $roof;
        }

        $roofsWithACopy = DB::table('assessments as copy')
            ->join('assessments as original', function (JoinClause $join): void {
                $join->on('original.fetched_at', '=', 'copy.fetched_at')
                    ->on('original.horizon_hash', '=', 'copy.horizon_hash')
                    ->on('original.lat', '=', 'copy.lat')
                    ->on('original.lng', '=', 'copy.lng')
                    ->on('original.inputs', '=', 'copy.inputs');
            })
            ->where('original.id', $assessment->id)
            ->whereNotNull('copy.roof_id')
            ->select('copy.roof_id');

        return $user->roofs()->whereIn('roofs.id', $roofsWithACopy)->orderBy('roofs.id')->first();
    }

    /**
     * The stored AssessRequest body; anything but an object counts as empty.
     *
     * @return array<string, mixed>
     */
    private function inputs(Assessment $assessment): array
    {
        $inputs = $assessment->getAttribute('inputs');

        return is_array($inputs) ? $inputs : [];
    }

    /**
     * The values a roof takes from the assessment, checked against what a roof
     * accepts. The assessment columns win over the inputs of the same name.
     *
     * @param  array<string, mixed>  $inputs
     * @return RoofValues
     *
     * @throws UnsavableAssessment naming the first value that fails
     */
    private function validated(Assessment $assessment, array $inputs): array
    {
        $validator = Validator::make([
            ...$inputs,
            'horizon' => data_get($assessment->getAttribute('horizon'), 'combined'),
            'kwp' => $assessment->kwp,
            'tilt_deg' => $assessment->tilt_deg,
            'aspect_deg' => $assessment->aspect_deg,
        ], [
            'roof_type' => ['required', Rule::in(['flat', 'mono', 'gable'])],
            'building_type' => ['required', Rule::in(['house', 'apartment_building', 'other'])],
            'phases' => ['required', 'integer', Rule::in([1, 3])],
            'connection_kw' => ['required', 'numeric', 'gt:0'],
            'has_discount' => ['required', 'boolean'],
            'building_id' => ['nullable', 'string'],
            'emapa_building_id' => ['nullable', 'integer'],
            'horizon' => ['required', 'list', 'size:36'],
            'horizon.*' => ['required', 'numeric'],
            'kwp' => ['required', 'numeric', 'gt:0'],
            'tilt_deg' => ['required', 'numeric', 'between:0,90'],
            'aspect_deg' => ['required', 'numeric', 'between:-180,180'],
        ]);

        if ($validator->fails()) {
            $failed = $validator->failed();
            $attribute = (string) array_key_first($failed);
            $rule = (string) array_key_first($failed[$attribute]);

            throw new UnsavableAssessment("The assessment value [{$attribute}] fails the [{$rule}] rule.");
        }

        /** @var RoofValues */
        return $validator->validated();
    }

    /**
     * One polygon of the outline: the part of the drawn, Overture or eMapa
     * outline nearest to the assessed point (the part that contains it has
     * distance 0), the larger one at the same distance, measured in one query.
     * The outline is first repaired as roof-geometry repairs it (a bowtie
     * becomes two triangles, an unclosed ring is closed); an outline that
     * repairs to nothing has no part. Heights are dropped (ST_Force2D), so
     * the GeoJSON, area and points are 2D like roofs.geom.
     *
     * @param  array<string, mixed>  $inputs
     * @return Outline
     *
     * @throws UnsavableAssessment without a usable outline
     */
    private function outline(Assessment $assessment, array $inputs): array
    {
        [$source, $bindings, $description] = $this->outlineSource($inputs);
        $repaired = sprintf("ST_CollectionExtract(ST_MakeValid(%s, '%s'), %d)", $source, self::MAKE_VALID_PARAMS, self::POLYGON_TYPE);
        $point = $this->sql(Geo::point($assessment->lat, $assessment->lng));
        $areaM2 = $this->sql(Geo::areaM2('part'));

        try {
            $part = DB::selectOne(<<<SQL
                select ST_AsGeoJSON(part) as geojson,
                    {$areaM2} as area_m2,
                    ST_Y(ST_Centroid(part)) as centroid_lat,
                    ST_X(ST_Centroid(part)) as centroid_lng,
                    ST_Y(ST_PointOnSurface(part)) as surface_lat,
                    ST_X(ST_PointOnSurface(part)) as surface_lng
                from (select ST_Force2D((ST_Dump({$repaired})).geom) as part) as parts
                where ST_GeometryType(part) = 'ST_Polygon'
                order by ST_Distance(part::geography, {$point}::geography), ST_Area(part::geography) desc
                limit 1
                SQL, $bindings);
        } catch (QueryException $exception) {
            $error = $exception->getPrevious()?->getMessage() ?? $exception->getMessage();

            throw new UnsavableAssessment("PostGIS rejected {$description}: {$error}");
        }

        if (! $part instanceof stdClass
            || ! is_string($part->geojson)
            || ! is_numeric($part->area_m2) || (float) $part->area_m2 <= 0
            || ! is_numeric($part->centroid_lat) || ! is_numeric($part->centroid_lng)
            || ! is_numeric($part->surface_lat) || ! is_numeric($part->surface_lng)) {
            throw new UnsavableAssessment("Found no polygon with an area in {$description}.");
        }

        /** @var array<string, mixed> $geojson */
        $geojson = json_decode($part->geojson, true, 512, JSON_THROW_ON_ERROR);

        return [
            'geojson' => $geojson,
            'area_m2' => (float) $part->area_m2,
            'centroid_lat' => (float) $part->centroid_lat,
            'centroid_lng' => (float) $part->centroid_lng,
            'surface_lat' => (float) $part->surface_lat,
            'surface_lng' => (float) $part->surface_lng,
        ];
    }

    /**
     * The SQL of the outline geometry, its bindings and a description for the
     * log. The drawn outline comes first, also beside an Overture or eMapa
     * building (the map and chat send the Overture outline as the polygon): it is
     * the outline the user saw or drew.
     *
     * @param  array<string, mixed>  $inputs
     * @return array{string, list<int|string>, string}
     *
     * @throws UnsavableAssessment without an outline source
     */
    private function outlineSource(array $inputs): array
    {
        $polygon = $inputs['polygon'] ?? null;
        $buildingId = $inputs['building_id'] ?? null;
        $emapaBuildingId = $inputs['emapa_building_id'] ?? null;

        if ($polygon !== null) {
            if (! is_array($polygon) || ! in_array($polygon['type'] ?? null, ['Polygon', 'MultiPolygon'], true)) {
                throw new UnsavableAssessment('The drawn outline is not a GeoJSON Polygon or MultiPolygon.');
            }

            /** @var array<string, mixed> $polygon */
            return [$this->sql(Geo::fromGeoJson($polygon)), [], 'the drawn outline'];
        }

        if (is_string($buildingId)) {
            return ['(select geom from buildings where id = ?)', [$buildingId], "Overture building [{$buildingId}]"];
        }

        if (is_int($emapaBuildingId) || (is_string($emapaBuildingId) && ctype_digit($emapaBuildingId))) {
            return ['(select geom from buildings_emapa where id = ?)', [(int) $emapaBuildingId], "eMapa building [{$emapaBuildingId}]"];
        }

        throw new UnsavableAssessment('The assessment has no outline: no polygon, building_id or emapa_building_id.');
    }

    /**
     * Writes the roof. Its eMapa building is the one the assessment named,
     * else the one under a point of the roof.
     *
     * @param  RoofValues  $values
     * @param  Outline  $outline
     */
    private function createRoof(User $user, array $values, array $outline): Roof
    {
        $emapaBuildingId = $values['emapa_building_id'] ?? null;

        $roof = new Roof;
        $roof->forceFill([
            'user_id' => $user->id,
            'building_id' => $values['building_id'] ?? null,
            'emapa_building_id' => $emapaBuildingId === null
                ? $this->emapaBuildingAt($outline['surface_lat'], $outline['surface_lng'])
                : (int) $emapaBuildingId,
            'geom' => Geo::fromGeoJson($outline['geojson']),
            'area_m2' => $outline['area_m2'],
            'roof_type' => $values['roof_type'],
            'tilt_deg' => (float) $values['tilt_deg'],
            'aspect_deg' => (float) $values['aspect_deg'],
            'kwp' => (float) $values['kwp'],
            'connection_kw' => (float) $values['connection_kw'],
            'phases' => (int) $values['phases'],
            'building_type' => $values['building_type'],
            'has_discount' => (bool) $values['has_discount'],
            'horizon_json' => array_map(floatval(...), $values['horizon']),
            'grid_cell' => GridCell::forPoint($outline['centroid_lat'], $outline['centroid_lng']),
            'label' => $this->labeler->label($outline['surface_lat'], $outline['surface_lng'], $user->roofs()->count() + 1),
            'is_showcase' => false,
        ])->save();

        return $roof;
    }

    /**
     * The eMapa building whose outline contains the point, if any.
     */
    private function emapaBuildingAt(float $lat, float $lng): ?int
    {
        $id = DB::table('buildings_emapa')
            ->whereRaw('ST_Contains(geom, ST_SetSRID(ST_MakePoint(?, ?), 4326))', [$lng, $lat])
            ->orderBy('id')
            ->value('id');

        return $id === null ? null : (int) $id;
    }

    private function sql(Expression $expression): string
    {
        return (string) $expression->getValue(DB::getQueryGrammar());
    }
}
