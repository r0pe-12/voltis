<?php

use App\Services\Buildings\BuildingStatistics;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Tests\Feature\Buildings\BuildingFixtures;

beforeEach(function (): void {
    // Independent of IMPORT_BBOX in the local .env.testing; tests that need other boxes override it.
    config(['voltis.import_bbox' => '18.43,41.85,20.36,43.56']);
    $this->dir = sys_get_temp_dir().'/voltis-report-'.Str::random(8);
    File::ensureDirectoryExists($this->dir);
});

afterEach(function (): void {
    File::deleteDirectory($this->dir);
});

/**
 * The four buildings of the plan's Task 3, side by side without overlapping.
 */
function insertReportBuildings(): void
{
    BuildingFixtures::insertOverture('a', BuildingFixtures::rectangle(19.2800, 42.4400, 19.2802, 42.4402), [
        'height' => 10.0, 'num_floors' => 3, 'roof_shape' => 'flat', 'class' => 'apartments', 'source' => 'OpenStreetMap',
    ]);
    BuildingFixtures::insertOverture('b', BuildingFixtures::rectangle(19.2810, 42.4400, 19.2812, 42.4402), [
        'num_floors' => 2, 'roof_direction' => 90.0, 'class' => 'house', 'source' => 'OpenStreetMap',
    ]);
    BuildingFixtures::insertOverture('c', BuildingFixtures::rectangle(19.2820, 42.4400, 19.2822, 42.4402), [
        'source' => 'Microsoft ML Buildings',
    ]);
    BuildingFixtures::insertOverture('d', BuildingFixtures::rectangle(19.2830, 42.4400, 19.2832, 42.4402), [
        'source' => 'Google Open Buildings',
    ]);
}

it('counts attribute coverage and sources', function (): void {
    insertReportBuildings();

    expect(app(BuildingStatistics::class)->collect())->toBe([
        'total' => 4,
        'with_height' => 1,
        'with_num_floors' => 2,
        'with_known_height' => 2,
        'with_roof_shape' => 1,
        'with_roof_direction' => 1,
        'by_source' => ['OpenStreetMap' => 2, 'Google Open Buildings' => 1, 'Microsoft ML Buildings' => 1],
        'by_class' => ['(bez klase)' => 2, 'apartments' => 1, 'house' => 1],
    ]);
});

it('writes the import report', function (): void {
    insertReportBuildings();
    config(['voltis.import_bbox' => '18.43,41.85,20.36,43.56']);
    $this->travelTo(CarbonImmutable::parse('2026-12-05 10:00:00', 'UTC'));
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--release' => '2026-11-19.0', '--output' => $output])
        ->expectsOutputToContain('Ukupno zgrada')
        ->assertSuccessful();

    expect(File::get($output))
        ->toContain("- Izdanje: `2026-11-19.0`\n")
        ->toContain("- Okvir (xmin,ymin,xmax,ymax; više okvira odvojeno sa ;): `18.43,41.85,20.36,43.56`\n")
        ->toContain("- Granica: samo zgrade koje sijeku granicu Crne Gore (`montenegro_border`)\n")
        ->toContain("- Napravljeno: 2026-12-05 10:00 UTC\n")
        ->toContain("| Ukupno zgrada | 4 | 100,0 % |\n")
        ->toContain("| Sa visinom (`height`) | 1 | 25,0 % |\n")
        ->toContain("| Sa poznatom visinom (`height` ili `num_floors`) | 2 | 50,0 % |\n")
        ->toContain("| OpenStreetMap | 2 | 50,0 % |\n")
        ->toContain("| (bez klase) | 2 | 50,0 % |\n");
});

it('formats thousands for Montenegrin readers', function (): void {
    $markdown = BuildingStatistics::toMarkdown(
        [
            'total' => 12345,
            'with_height' => 1234,
            'with_num_floors' => 0,
            'with_known_height' => 0,
            'with_roof_shape' => 0,
            'with_roof_direction' => 0,
            'by_source' => [],
            'by_class' => [],
        ],
        '2026-11-19.0',
        '19.18,42.38,19.32,42.52',
        CarbonImmutable::parse('2026-12-05 10:00:00', 'UTC'),
    );

    expect($markdown)
        ->toContain("| Ukupno zgrada | 12.345 | 100,0 % |\n")
        ->toContain("| Sa visinom (`height`) | 1.234 | 10,0 % |\n");
});

it('reports an empty table without dividing by zero', function (): void {
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--release' => '2026-11-19.0', '--output' => $output])
        ->assertSuccessful();

    expect(File::get($output))->toContain("| Ukupno zgrada | 0 | – |\n");
});

it('lists every import box', function (): void {
    config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52;19.5,42.8,19.55,42.85']);
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--release' => '2026-11-19.0', '--output' => $output])
        ->assertSuccessful();

    expect(File::get($output))->toContain('`19.18,42.38,19.32,42.52;19.5,42.8,19.55,42.85`');
});

it('counts buildings without a source and orders ties by name', function (): void {
    BuildingFixtures::insertOverture('a', BuildingFixtures::rectangle(19.2800, 42.4400, 19.2802, 42.4402), ['source' => null, 'class' => 'school']);
    BuildingFixtures::insertOverture('b', BuildingFixtures::rectangle(19.2810, 42.4400, 19.2812, 42.4402), ['source' => 'OpenStreetMap', 'class' => 'house']);
    BuildingFixtures::insertOverture('c', BuildingFixtures::rectangle(19.2820, 42.4400, 19.2822, 42.4402), ['source' => 'OpenStreetMap', 'class' => 'garage']);

    $stats = app(BuildingStatistics::class)->collect();

    expect($stats['by_source'])->toBe(['OpenStreetMap' => 2, '(bez izvora)' => 1])
        ->and($stats['by_class'])->toBe(['garage' => 1, 'house' => 1, 'school' => 1]);
});

it('takes the release from the configuration', function (): void {
    config(['voltis.overture_release' => '2026-10-22.0']);
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--output' => $output])->assertSuccessful();

    expect(File::get($output))->toContain("- Izdanje: `2026-10-22.0`\n");
});

it('refuses to write a report without a release', function (): void {
    config(['voltis.overture_release' => '']);
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--output' => $output])
        ->expectsOutputToContain('Ukupno zgrada')
        ->expectsOutputToContain('Izdanje Overture-a nije zadato')
        ->assertFailed();

    expect(File::exists($output))->toBeFalse();
});

it('refuses to write a report for a malformed import box', function (): void {
    config(['voltis.import_bbox' => '19.18,42.38,19.32']);
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--release' => '2026-11-19.0', '--output' => $output])
        ->expectsOutputToContain('Ukupno zgrada')
        ->expectsOutputToContain('Okvir uvoza (IMPORT_BBOX) nije ispravan')
        ->assertFailed();

    expect(File::exists($output))->toBeFalse();
});

it('refuses to write a report for a malformed release', function (string $release): void {
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--release' => $release, '--output' => $output])
        ->expectsOutputToContain('Ukupno zgrada')
        ->expectsOutputToContain('Neispravno izdanje Overture-a')
        ->assertFailed();

    expect(File::exists($output))->toBeFalse();
})->with([
    'backtick' => ['2026-11-19.0` x'],
    'line break' => ["2026-11-19.0\n# x"],
    'not a release' => ['latest'],
]);

it('prints the statistics without writing a report when no output is given', function (): void {
    config(['voltis.overture_release' => '']);
    insertReportBuildings();

    $this->artisan('voltis:buildings-report')
        ->expectsOutputToContain('Ukupno zgrada')
        ->expectsOutputToContain('Google Open Buildings')
        ->doesntExpectOutputToContain('Izvještaj je upisan')
        ->assertSuccessful();
});

it('resolves a relative output path against the project root', function (): void {
    $relative = 'storage/framework/testing/voltis-report-'.Str::random(8).'/r.md';
    $workingDirectory = getcwd();
    chdir($this->dir);

    try {
        $this->artisan('voltis:buildings-report', ['--release' => '2026-11-19.0', '--output' => $relative])->assertSuccessful();

        expect(File::exists(base_path($relative)))->toBeTrue()
            ->and(File::exists($this->dir.'/'.$relative))->toBeFalse();
    } finally {
        chdir((string) $workingDirectory);
        File::deleteDirectory(dirname(base_path($relative)));
    }
});

it('escapes a pipe in a class name', function (): void {
    BuildingFixtures::insertOverture('a', BuildingFixtures::rectangle(19.2800, 42.4400, 19.2802, 42.4402), ['class' => 'a|b']);
    $output = $this->dir.'/r.md';

    $this->artisan('voltis:buildings-report', ['--release' => '2026-11-19.0', '--output' => $output])->assertSuccessful();

    expect(File::get($output))->toContain("| a\\|b | 1 | 100,0 % |\n");
});
