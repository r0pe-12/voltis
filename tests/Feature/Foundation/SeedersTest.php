<?php

use App\Models\Roof;
use App\Models\User;
use App\Support\Geo;
use App\Support\GridCell;
use App\Support\Parameters;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Pest\Expectation;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:00:00'));

    $this->seed();
});

it('seeds every parameter row with the value valid on each date', function (): void {
    $parameters = app(Parameters::class);

    expect(DB::table('parameters')->count())->toBe(60)
        ->and(DB::table('parameters')->distinct()->count('key'))->toBe(46)
        ->and($parameters->value('system_loss'))->toBe(0.14)
        ->and($parameters->get('network_fee_vt', CarbonImmutable::parse('2026-12-04'))->value)->toBe(0.039178)
        ->and($parameters->get('network_fee_vt', CarbonImmutable::parse('2027-01-03'))->value)->toBe(0.034534)
        ->and($parameters->get('network_fee_vt', CarbonImmutable::parse('2028-06-01'))->value)->toBe(0.034084)
        ->and($parameters->get('energy_price_vt', CarbonImmutable::parse('2028-06-01'))->value)->toBe(0.052424)
        ->and(DB::table('parameters')->where('needs_source', true)->distinct()->pluck('key')->all())->toBe(['assumed_building_height']);
});

it('gives the demo user eight roofs with one showcase roof of its real area', function (): void {
    $demoUser = User::query()->where('email', config('voltis.demo_email'))->sole();
    $roofs = Roof::query()->whereBelongsTo($demoUser)->get();
    $showcaseRoofs = $roofs->where('is_showcase', true);

    expect($roofs)->toHaveCount(8)
        ->and($showcaseRoofs)->toHaveCount(1)
        ->and($showcaseRoofs->sole()->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02);
});

it('places every demo roof inside the Montenegro border', function (): void {
    $roofsInside = DB::table('roofs')
        ->whereExists(fn (Builder $border): Builder => $border->from('montenegro_border')->whereRaw('ST_Contains(montenegro_border.geom, roofs.geom)'))
        ->count();

    expect(DB::table('roofs')->count())->toBe(8)
        ->and($roofsInside)->toBe(8);
});

it('leaves a neighbouring town outside the Montenegro border', function (float $lat, float $lng): void {
    $point = DB::getQueryGrammar()->getValue(Geo::point($lat, $lng));

    expect(DB::table('montenegro_border')->count())->toBe(1)
        ->and(DB::table('montenegro_border')->whereRaw("ST_Contains(geom, {$point})")->exists())->toBeFalse();
})->with([
    'Dubrovnik' => [42.6507, 18.0944],
    'Skadar' => [42.0683, 19.5126],
    'Trebinje' => [42.7114, 18.3442],
]);

it('puts every demo roof in the grid cell of its centroid', function (): void {
    $roofs = DB::table('roofs')
        ->select('grid_cell')
        ->selectRaw('ST_Y(ST_Centroid(geom)) as centroid_lat, ST_X(ST_Centroid(geom)) as centroid_lng')
        ->get();

    expect($roofs)->toHaveCount(8);

    foreach ($roofs as $roof) {
        expect($roof->grid_cell)->toBe(GridCell::forPoint((float) $roof->centroid_lat, (float) $roof->centroid_lng));
    }
});

it('stores a horizon of 36 angles for every demo roof', function (): void {
    $roofs = Roof::query()->get();

    expect($roofs)->toHaveCount(8);

    foreach ($roofs as $roof) {
        expect($roof->horizon_json)->toBeList()->toHaveCount(36)
            ->each(fn (Expectation $angle): Expectation => $angle->toBeNumeric()->not->toBeString());
    }

    expect($roofs->sole('is_showcase', true)->horizon_json[0])->toBe(3.8);
});
