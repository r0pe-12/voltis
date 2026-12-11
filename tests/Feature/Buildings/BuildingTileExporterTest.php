<?php

use App\Contracts\Data\OptimalAngles;
use App\Contracts\PvgisClient;
use App\Exceptions\NotImplemented;
use App\Exceptions\SourceUnavailable;
use App\Services\Buildings\BuildingTileExporter;
use App\Services\Buildings\TileExportReport;
use App\Support\GridCell;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Mockery\MockInterface;
use Tests\Feature\Buildings\BuildingFixtures;

beforeEach(function (): void {
    BuildingFixtures::orientationParameters();
    BuildingFixtures::parameter('floor_height', 3.0, 'm');
    BuildingFixtures::parameter('assumed_building_height', null, 'm');

    $this->pvgis = $this->mock(PvgisClient::class);
    $this->pvgis->shouldReceive('optimalAngles')->with(42.4375, 19.2875)->andReturn(new OptimalAngles(37.0, -2.0, 1411.0));

    $this->dir = sys_get_temp_dir().'/voltis-tiles-'.Str::random(8);
    File::ensureDirectoryExists($this->dir);
    $this->path = $this->dir.'/buildings-tiles.geojsonseq';

    // All five buildings lie in grid cell 42.4375_19.2875.
    BuildingFixtures::insertOverture('ovt-showcase', BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()), ['height' => 12.0]);
    BuildingFixtures::insertOverture('ovt-floors', BuildingFixtures::rectangle(19.2800, 42.4400, 19.2804, 42.4401), ['num_floors' => 4]);
    BuildingFixtures::insertOverture('ovt-flat', BuildingFixtures::rectangle(19.2800, 42.4410, 19.2802, 42.4413), ['roof_shape' => 'flat']);
    BuildingFixtures::insertOverture('ovt-direction', BuildingFixtures::rectangle(19.2800, 42.4420, 19.2804, 42.4421), ['roof_direction' => 0.0]);
    BuildingFixtures::insertOverture('ovt-unknown', BuildingFixtures::rectangle(19.2800, 42.4430, 19.2802, 42.4431));
});

afterEach(function (): void {
    File::deleteDirectory($this->dir);
});

/**
 * The features of an exported GeoJSONSeq file by building id; every
 * non-empty line must be a JSON object (File::lines() also yields the empty
 * string after the final newline; the line count is checked with file()).
 *
 * @return array<string, array{type: string, geometry: array{type: string, coordinates: list<mixed>}, properties: array<string, mixed>}>
 */
function exportedBuildingTiles(string $path): array
{
    $features = [];

    foreach (File::lines($path) as $line) {
        if ($line === '') {
            continue;
        }

        $feature = json_decode($line, true, flags: JSON_THROW_ON_ERROR);
        $features[$feature['properties']['id']] = $feature;
    }

    return $features;
}

/**
 * Adds ovt-niksic in its own grid cell, where PVGIS is not implemented yet,
 * and returns that cell.
 */
function insertTileBuildingWithoutPvgis(MockInterface $pvgis): string
{
    BuildingFixtures::insertOverture('ovt-niksic', BuildingFixtures::rectangle(18.9443, 42.7730, 18.9447, 42.7732));
    $cell = GridCell::forPoint(42.7731, 18.9445);
    $center = GridCell::center($cell);
    $pvgis->shouldReceive('optimalAngles')->with($center['lat'], $center['lng'])->andThrow(new NotImplemented('PvgisClient::optimalAngles'));

    return $cell;
}

it('exports one GeoJSON feature per building with tile properties', function (): void {
    $report = app(BuildingTileExporter::class)->export($this->path);

    $features = exportedBuildingTiles($this->path);

    expect(file($this->path, FILE_IGNORE_NEW_LINES))->toHaveCount(5)
        ->and(array_keys($features))->toEqualCanonicalizing(['ovt-showcase', 'ovt-floors', 'ovt-flat', 'ovt-direction', 'ovt-unknown']);

    foreach ($features as $feature) {
        expect($feature['type'])->toBe('Feature')
            ->and($feature['geometry']['type'])->toBe('MultiPolygon')
            ->and(array_diff(array_keys($feature['properties']), ['id', 'render_height', 'height_known', 'potential']))->toBe([]);
    }

    $showcase = $features['ovt-showcase']['properties'];
    $floors = $features['ovt-floors']['properties'];
    $flat = $features['ovt-flat']['properties'];
    $direction = $features['ovt-direction']['properties'];
    $unknown = $features['ovt-unknown']['properties'];

    expect($showcase['render_height'])->toBe(12.0)
        ->and($showcase['height_known'])->toBeTrue()
        ->and($showcase['potential'])->toBeInt()->toEqualWithDelta(1270, 4)
        ->and($floors['render_height'])->toBe(12.0)
        ->and($floors['height_known'])->toBeTrue()
        ->and($floors['potential'])->toBe(1402)
        ->and($flat['potential'])->toBe(1411)
        ->and($flat)->not->toHaveKey('render_height')
        ->and($flat['height_known'])->toBeFalse()
        ->and($direction['potential'])->toBe(1123)
        ->and($direction)->not->toHaveKey('render_height')
        ->and($direction['height_known'])->toBeFalse()
        ->and($unknown)->not->toHaveKey('render_height')
        ->and($unknown['height_known'])->toBeFalse()
        ->and($unknown['potential'])->toBe(1402)
        ->and($features['ovt-floors']['geometry']['coordinates'])
        ->toBe([[[[19.28, 42.44], [19.2804, 42.44], [19.2804, 42.4401], [19.28, 42.4401], [19.28, 42.44]]]])
        ->and($report)->toEqual(new TileExportReport(buildings: 5, withPotential: 5, withKnownHeight: 2, failedCells: []));
});

it('uses the assumed height when the team sets it', function (): void {
    DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => 6.0]);

    $report = app(BuildingTileExporter::class)->export($this->path);

    $features = exportedBuildingTiles($this->path);

    expect($features['ovt-unknown']['properties']['render_height'])->toBe(6.0)
        ->and($features['ovt-unknown']['properties']['height_known'])->toBeFalse()
        ->and($features['ovt-showcase']['properties']['render_height'])->toBe(12.0)
        ->and($features['ovt-floors']['properties']['render_height'])->toBe(12.0)
        // ovt-flat and ovt-direction have neither a height nor floors either.
        ->and($features['ovt-flat']['properties']['render_height'])->toBe(6.0)
        ->and($features['ovt-flat']['properties']['height_known'])->toBeFalse()
        ->and($features['ovt-direction']['properties']['render_height'])->toBe(6.0)
        ->and($features['ovt-direction']['properties']['height_known'])->toBeFalse()
        ->and($report->withKnownHeight)->toBe(2);
});

it('leaves potential out where PVGIS is not available', function (): void {
    $niksicCell = insertTileBuildingWithoutPvgis($this->pvgis);

    $report = app(BuildingTileExporter::class)->export($this->path);

    $features = exportedBuildingTiles($this->path);
    $withPotential = array_keys(array_filter($features, fn (array $feature): bool => array_key_exists('potential', $feature['properties'])));

    expect($features)->toHaveCount(6)
        ->and($features['ovt-niksic']['properties'])->not->toHaveKey('potential')
        ->and($withPotential)->toEqualCanonicalizing(['ovt-showcase', 'ovt-floors', 'ovt-flat', 'ovt-direction', 'ovt-unknown'])
        ->and($report->failedCells)->toBe([$niksicCell])
        ->and($report->buildings)->toBe(6)
        ->and($report->withPotential)->toBe(5);
});

it('does not need orientation parameters while PVGIS is down', function (): void {
    DB::table('parameters')->where('key', 'like', 'orientation_yield_%')->delete();
    $this->mock(PvgisClient::class)->shouldReceive('optimalAngles')->andThrow(new SourceUnavailable('pvgis', 'timeout'));

    $report = app(BuildingTileExporter::class)->export($this->path);

    $features = exportedBuildingTiles($this->path);

    expect($features)->toHaveCount(5)
        ->and(array_filter($features, fn (array $feature): bool => array_key_exists('potential', $feature['properties'])))->toBe([])
        ->and($report->withPotential)->toBe(0)
        ->and($report->failedCells)->toBe(['42.4375_19.2875']);
});

it('reports the export on the console', function (): void {
    $this->artisan('voltis:export-building-tiles', ['path' => $this->path])
        ->expectsOutputToContain('Izvezeno zgrada: 5; sa potencijalom: 5; sa poznatom visinom: 2.')
        ->doesntExpectOutputToContain('Ćelije bez PVGIS optimuma')
        ->assertSuccessful();

    expect(exportedBuildingTiles($this->path))->toHaveCount(5);
});

it('summarises cells without an optimum in one warning', function (): void {
    $niksicCell = insertTileBuildingWithoutPvgis($this->pvgis);

    $exitCode = Artisan::call('voltis:export-building-tiles', ['path' => $this->path]);
    $output = Artisan::output();

    expect($exitCode)->toBe(Command::SUCCESS)
        ->and(substr_count($output, "Ćelije bez PVGIS optimuma: 1 (npr. {$niksicCell}) — zgrade u njima nemaju potencijal."))->toBe(1)
        ->and(substr_count($output, 'Ćelije bez PVGIS optimuma'))->toBe(1)
        ->and($output)->toContain('Izvezeno zgrada: 6; sa potencijalom: 5; sa poznatom visinom: 2.');
});

it('names at most five cells in the warning', function (): void {
    // Asked once for 10 buildings in 6 cells: the whole run shares one CellOptimums.
    $this->mock(PvgisClient::class)->shouldReceive('optimalAngles')->once()->andThrow(new NotImplemented('PvgisClient::optimalAngles'));
    // Ids sort after the five buildings above, one building per grid cell north of theirs.
    foreach ([42.4625, 42.4875, 42.5125, 42.5375, 42.5625] as $index => $lat) {
        BuildingFixtures::insertOverture("ovt-x{$index}", BuildingFixtures::rectangle(19.2870, $lat - 0.0001, 19.2880, $lat + 0.0001));
    }

    $exitCode = Artisan::call('voltis:export-building-tiles', ['path' => $this->path]);
    $output = Artisan::output();

    expect($exitCode)->toBe(Command::SUCCESS)
        ->and(substr_count($output, 'Ćelije bez PVGIS optimuma: 6 (npr. 42.4375_19.2875, 42.4625_19.2875, 42.4875_19.2875, 42.5125_19.2875, 42.5375_19.2875)'))->toBe(1)
        ->and($output)->not->toContain('42.5625_19.2875');
});

it('fails with the path when the file cannot be written', function (): void {
    $path = $this->dir.'/missing/buildings-tiles.geojsonseq';

    expect(fn (): TileExportReport => app(BuildingTileExporter::class)->export($path))
        ->toThrow(RuntimeException::class, "Cannot write the building tiles file [{$path}].");
});

it('skips buildings with an empty outline', function (): void {
    BuildingFixtures::insertOverture('ovt-empty', ['type' => 'MultiPolygon', 'coordinates' => []]);

    $report = app(BuildingTileExporter::class)->export($this->path);

    expect(exportedBuildingTiles($this->path))->not->toHaveKey('ovt-empty')->toHaveCount(5)
        ->and($report->buildings)->toBe(5);
});
