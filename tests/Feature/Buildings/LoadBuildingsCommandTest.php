<?php

use App\Models\Building;
use App\Support\Geo;
use Database\Seeders\MontenegroBorderSeeder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Tests\Feature\Buildings\BuildingFixtures;

beforeEach(function (): void {
    $this->dir = sys_get_temp_dir().'/voltis-overture-'.Str::random(8);
    File::ensureDirectoryExists($this->dir);
    $this->file = $this->dir.'/buildings-test.ndjson';
    $this->freezeTime();
    $this->seed(MontenegroBorderSeeder::class);
});

afterEach(function (): void {
    File::deleteDirectory($this->dir);
});

/**
 * The ten lines of the NDJSON file of the plan's Task 2 (strings are written
 * verbatim, arrays as JSON); `$showcase` overrides attributes of the first
 * building.
 *
 * @param  array<string, mixed>  $showcase
 */
function overtureTestNdjson(array $showcase = []): string
{
    $unknown = ['class' => null, 'height' => null, 'num_floors' => null, 'roof_shape' => null, 'roof_direction' => null];
    $first = [
        'id' => 'gers-0001',
        'class' => 'apartments',
        'height' => 12.5,
        'num_floors' => 4,
        'roof_shape' => 'gabled',
        'roof_direction' => 144.0,
        'source' => 'OpenStreetMap',
        'geometry' => BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()),
    ];

    $lines = [
        [...$first, ...$showcase],
        ['id' => 'gers-0002', ...$unknown, 'source' => 'Microsoft ML Buildings', 'geometry' => [
            'type' => 'MultiPolygon',
            'coordinates' => [
                BuildingFixtures::rectangle(19.2800, 42.4400, 19.2804, 42.4401)['coordinates'],
                BuildingFixtures::rectangle(19.2806, 42.4400, 19.2808, 42.4401)['coordinates'],
            ],
        ]],
        ['id' => 'gers-0003', ...$unknown, 'height' => 0, 'num_floors' => 0, 'roof_direction' => 400, 'source' => 'Google Open Buildings',
            'geometry' => json_encode(BuildingFixtures::rectangle(19.2810, 42.4400, 19.2812, 42.4402), JSON_THROW_ON_ERROR)],
        ['id' => 'gers-0004', ...$unknown, 'source' => 'Microsoft ML Buildings', 'geometry' => BuildingFixtures::polygon(
            [[19.2900, 42.4300], [19.2904, 42.4304], [19.2904, 42.4300], [19.2900, 42.4304], [19.2900, 42.4300]],
        )],
        'not json',
        Arr::except($first, 'id'),
        ['id' => 'gers-0007', ...$unknown, 'source' => 'OpenStreetMap', 'geometry' => ['type' => 'Point', 'coordinates' => [19.2820, 42.4400]]],
        ['id' => 'gers-0008', ...$unknown, 'source' => 'OpenStreetMap', 'geometry' => BuildingFixtures::polygon(
            [[19.2830, 42.4400], [19.2832, 42.4400], [19.2830, 42.4400]],
        )],
        '',
        ['id' => 'gers-0005', ...$unknown, 'source' => 'OpenStreetMap', 'geometry' => BuildingFixtures::rectangle(19.5124, 42.0681, 19.5128, 42.0685)],
    ];

    return implode("\n", array_map(
        fn (array|string $line): string => is_string($line) ? $line : json_encode($line, JSON_THROW_ON_ERROR),
        $lines,
    ))."\n";
}

it('loads Overture buildings', function (): void {
    File::put($this->file, overtureTestNdjson());

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Učitano zgrada: 4, van Crne Gore: 1, preskočeno: 4.')
        ->expectsOutputToContain('buildings-test.ndjson:5 neispravna linija')
        ->expectsOutputToContain('buildings-test.ndjson:6 nema id')
        ->expectsOutputToContain('buildings-test.ndjson:7 neispravna geometrija')
        ->expectsOutputToContain('buildings-test.ndjson:8 neispravna geometrija')
        ->doesntExpectOutputToContain('buildings-test.ndjson:9')
        ->doesntExpectOutputToContain('buildings-test.ndjson:10')
        ->assertSuccessful();

    $area = DB::getQueryGrammar()->getValue(Geo::areaM2());
    $showcase = DB::table('buildings')
        ->where('id', 'gers-0001')
        ->selectRaw("class, height, num_floors, roof_shape, roof_direction, source, ST_GeometryType(geom) as geometry_type, ST_SRID(geom) as srid, {$area} as area_m2")
        ->sole();
    $unknown = DB::table('buildings')->where('id', 'gers-0003')->sole();

    expect($showcase->class)->toBe('apartments')
        ->and((float) $showcase->height)->toEqualWithDelta(12.5, 0.001)
        ->and((int) $showcase->num_floors)->toBe(4)
        ->and($showcase->roof_shape)->toBe('gabled')
        ->and((float) $showcase->roof_direction)->toEqualWithDelta(144.0, 0.001)
        ->and($showcase->source)->toBe('OpenStreetMap')
        ->and($showcase->geometry_type)->toBe('ST_MultiPolygon')
        ->and((int) $showcase->srid)->toBe(4326)
        ->and((float) $showcase->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and((int) DB::table('buildings')->where('id', 'gers-0002')->value(DB::raw('ST_NumGeometries(geom)')))->toBe(2)
        ->and($unknown->height)->toBeNull()
        ->and($unknown->num_floors)->toBeNull()
        ->and($unknown->roof_direction)->toBeNull()
        ->and(Building::query()->orderBy('id')->pluck('id')->all())->toBe(['gers-0001', 'gers-0002', 'gers-0003', 'gers-0004'])
        ->and(Building::query()->get()->map(fn (Building $building): int => $building->imported_at->getTimestamp())->unique()->values()->all())
        ->toBe([now()->getTimestamp()]);
    $this->assertDatabaseMissing('buildings', ['id' => 'gers-0005']);
});

it('repairs a self-intersecting outline', function (): void {
    File::put($this->file, overtureTestNdjson());

    $this->artisan('voltis:load-buildings', ['path' => $this->file])->assertSuccessful();

    $bowtie = DB::table('buildings')
        ->where('id', 'gers-0004')
        ->selectRaw('ST_IsValid(geom) as is_valid, ST_GeometryType(geom) as geometry_type, ST_Area(geom) as area')
        ->sole();
    $containing = DB::select('select id from buildings where ST_Contains(geom, ST_SetSRID(ST_MakePoint(19.2903, 42.4302), 4326))');

    expect($bowtie->is_valid)->toBeTrue()
        ->and($bowtie->geometry_type)->toBe('ST_MultiPolygon')
        ->and((float) $bowtie->area)->toBeGreaterThan(0)
        ->and(array_column($containing, 'id'))->toBe(['gers-0004']);
});

it('is idempotent and updates attributes', function (): void {
    File::put($this->file, overtureTestNdjson());
    $this->artisan('voltis:load-buildings', ['path' => $this->file])->assertSuccessful();
    File::put($this->file, overtureTestNdjson(['height' => 15.0]));

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Učitano zgrada: 4, van Crne Gore: 1, preskočeno: 4.')
        ->assertSuccessful();

    expect(DB::table('buildings')->count())->toBe(4)
        ->and((float) DB::table('buildings')->where('id', 'gers-0001')->value('height'))->toEqualWithDelta(15.0, 0.001);
});

it('fails for a missing file', function (): void {
    $this->artisan('voltis:load-buildings', ['path' => $this->dir.'/nema.ndjson'])
        ->expectsOutputToContain('Fajl ne postoji:')
        ->assertFailed();
});

it('fails for a file that cannot be read', function (): void {
    File::put($this->file, overtureTestNdjson());
    chmod($this->file, 0o000);

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Fajl nije moguće pročitati:')
        ->assertFailed();

    expect(DB::table('buildings')->count())->toBe(0);
})->skip(fn (): bool => function_exists('posix_geteuid') && posix_geteuid() === 0, 'root reads every file');

it('refuses to load without the Montenegro border', function (): void {
    File::put($this->file, overtureTestNdjson());
    DB::table('montenegro_border')->delete();

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Granica Crne Gore nije učitana')
        ->assertFailed();

    expect(DB::table('buildings')->count())->toBe(0);
});

it('skips an outline that has no area left after the repair', function (): void {
    File::put($this->file, implode("\n", [
        json_encode(['id' => 'gers-flat-line', 'source' => 'Microsoft ML Buildings', 'geometry' => BuildingFixtures::polygon(
            [[19.2800, 42.4400], [19.2802, 42.4400], [19.2804, 42.4400], [19.2800, 42.4400]],
        )], JSON_THROW_ON_ERROR),
        json_encode(['id' => 'gers-0002', 'source' => 'OpenStreetMap', 'geometry' => BuildingFixtures::rectangle(19.2810, 42.4400, 19.2812, 42.4402)], JSON_THROW_ON_ERROR),
    ]));

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('buildings-test.ndjson:1 neispravna geometrija')
        ->expectsOutputToContain('Učitano zgrada: 1, van Crne Gore: 0, preskočeno: 1.')
        ->assertSuccessful();

    expect(DB::table('buildings')->pluck('id')->all())->toBe(['gers-0002']);
});

it('keeps the last line of a repeated id and stores empty strings as unknown', function (): void {
    $rectangle = BuildingFixtures::rectangle(19.2810, 42.4400, 19.2812, 42.4402);
    File::put($this->file, implode("\n", [
        json_encode(['id' => 'gers-0001', 'class' => 'house', 'height' => 10.0, 'roof_shape' => 'flat', 'source' => 'OpenStreetMap', 'geometry' => $rectangle], JSON_THROW_ON_ERROR),
        json_encode(['id' => 'gers-0001', 'class' => '', 'height' => 12.5, 'roof_shape' => ' ', 'source' => '', 'geometry' => $rectangle], JSON_THROW_ON_ERROR),
    ]));

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Učitano zgrada: 1, van Crne Gore: 0, preskočeno: 0.')
        ->assertSuccessful();

    $building = DB::table('buildings')->sole();

    expect((float) $building->height)->toEqualWithDelta(12.5, 0.001)
        ->and($building->class)->toBeNull()
        ->and($building->roof_shape)->toBeNull()
        ->and($building->source)->toBeNull();
});

it('stores values that do not fit their columns as unknown', function (): void {
    File::put($this->file, implode("\n", [
        json_encode([
            'id' => 'gers-huge',
            'class' => str_repeat('é', 255),
            'height' => 1e39,
            'roof_shape' => str_repeat('x', 256),
            'roof_direction' => 359.99999999,
            'source' => str_repeat('s', 256),
            'geometry' => BuildingFixtures::rectangle(19.2810, 42.4400, 19.2812, 42.4402),
        ], JSON_THROW_ON_ERROR),
        json_encode([
            'id' => 'gers-tiny',
            'height' => 1e-50,
            'roof_direction' => 1e-50,
            'source' => 'OpenStreetMap',
            'geometry' => BuildingFixtures::rectangle(19.2820, 42.4400, 19.2822, 42.4402),
        ], JSON_THROW_ON_ERROR),
    ]));

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Učitano zgrada: 2, van Crne Gore: 0, preskočeno: 0.')
        ->assertSuccessful();

    $huge = DB::table('buildings')->where('id', 'gers-huge')->sole();
    $tiny = DB::table('buildings')->where('id', 'gers-tiny')->sole();

    expect($huge->class)->toBe(str_repeat('é', 255))
        ->and($huge->height)->toBeNull()
        ->and($huge->roof_shape)->toBeNull()
        ->and($huge->roof_direction)->toBeNull()
        ->and($huge->source)->toBeNull()
        ->and($tiny->height)->toBeNull()
        ->and((float) $tiny->roof_direction)->toEqualWithDelta(0.0, 0.001);
});

it('drops the elevation of positions and skips coordinates that are not numbers', function (): void {
    File::put($this->file, implode("\n", [
        json_encode(['id' => 'gers-3d', 'source' => 'OpenStreetMap', 'geometry' => BuildingFixtures::polygon(
            [[19.2810, 42.4400, 50.0], [19.2812, 42.4400, 50.0], [19.2812, 42.4402, 50.0], [19.2810, 42.4402, 50.0], [19.2810, 42.4400, 50.0]],
        )], JSON_THROW_ON_ERROR),
        json_encode(['id' => 'gers-text', 'source' => 'OpenStreetMap', 'geometry' => BuildingFixtures::polygon(
            [[19.2820, 42.4400], ['19.2822', 42.4400], [19.2822, 42.4402], [19.2820, 42.4400]],
        )], JSON_THROW_ON_ERROR),
    ]));

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('buildings-test.ndjson:2 neispravna geometrija')
        ->expectsOutputToContain('Učitano zgrada: 1, van Crne Gore: 0, preskočeno: 1.')
        ->assertSuccessful();

    expect((int) DB::table('buildings')->where('id', 'gers-3d')->value(DB::raw('ST_NDims(geom)')))->toBe(2);
});

it('loads a file of more than one chunk', function (): void {
    $lines = [];

    for ($index = 0; $index < 1001; $index++) {
        $west = 19.2000 + ($index % 50) * 0.0010;
        $south = 42.4000 + intdiv($index, 50) * 0.0010;
        $lines[] = json_encode([
            'id' => sprintf('gers-%04d', $index),
            'source' => 'OpenStreetMap',
            'geometry' => BuildingFixtures::rectangle($west, $south, $west + 0.0002, $south + 0.0002),
        ], JSON_THROW_ON_ERROR);
    }

    File::put($this->file, implode("\n", $lines));

    $this->artisan('voltis:load-buildings', ['path' => $this->file])
        ->expectsOutputToContain('Učitano zgrada: 1001, van Crne Gore: 0, preskočeno: 0.')
        ->assertSuccessful();

    expect(DB::table('buildings')->count())->toBe(1001);
});
