<?php

use App\Models\ActualProduction;
use App\Models\Assessment;
use App\Models\BuildingEmapa;
use App\Models\HourlySeries;
use App\Models\Roof;
use App\Models\User;
use App\Support\Geo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

it('stores the showcase roof with its real area', function (): void {
    Roof::factory()->showcase()->create();

    expect(Roof::query()->select(Geo::areaM2())->value('st_area'))->toEqualWithDelta(159.93, 159.93 * 0.02);
});

it('converts an eMapa web-mercator polygon to 4326', function (): void {
    $feature = File::json(base_path('docs/design/data/raw/emapa_objekti_at.json'), JSON_THROW_ON_ERROR)['features'][0];

    BuildingEmapa::factory()->create([
        'id' => $feature['id'],
        'geom' => Geo::multi(Geo::fromWebMercatorGeoJson($feature['geometry'])),
    ]);

    $centroid = DB::selectOne(
        'select ST_Y(ST_Centroid(geom)) as lat, ST_X(ST_Centroid(geom)) as lng from buildings_emapa where id = ?',
        [$feature['id']],
    );

    expect($centroid->lat)->toEqualWithDelta(42.43226, 0.00005)
        ->and($centroid->lng)->toEqualWithDelta(19.27724, 0.00005);
});

it('deletes roofs and series with the user', function (): void {
    $user = User::factory()->create();
    $roof = Roof::factory()->for($user)->create();
    HourlySeries::factory()->for($roof)->count(2)->create();
    ActualProduction::factory()->for($roof)->count(2)->create();

    $otherRoof = Roof::factory()->create();
    HourlySeries::factory()->for($otherRoof)->create();
    ActualProduction::factory()->for($otherRoof)->create();

    $user->delete();

    expect(Roof::query()->pluck('id')->all())->toBe([$otherRoof->id])
        ->and(HourlySeries::query()->pluck('roof_id')->all())->toBe([$otherRoof->id])
        ->and(ActualProduction::query()->pluck('roof_id')->all())->toBe([$otherRoof->id]);
});

it('gives assessments uuid keys', function (): void {
    $assessment = Assessment::factory()->create();

    expect(Str::isUuid($assessment->id))->toBeTrue()
        ->and(Assessment::query()->find($assessment->id)?->is($assessment))->toBeTrue();
});
