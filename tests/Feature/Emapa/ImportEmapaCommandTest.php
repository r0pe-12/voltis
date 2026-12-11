<?php

use App\Services\Sources\Emapa\EmapaBulkImporter;
use App\Support\Geo;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

beforeEach(function (): void {
    $this->dir = sys_get_temp_dir().'/voltis-emapa-'.Str::random(8);
    File::ensureDirectoryExists($this->dir);

    $this->addressesFile = $this->dir.'/voltis-emapa-test-addresses.ndjson';
    $this->streetsFile = $this->dir.'/voltis-emapa-test-streets.ndjson';

    // Real features from storage/app/emapa.
    $this->botun = emapaAddress('Podgorica, Ulica Komunica Botun 45', '45', 19.19981512, 42.38106643);
    $this->aerodromska = emapaAddress('Podgorica, Aerodromska 22', '22', 19.27753884, 42.43199257);
    $this->babljak = emapaAddress('Babljak 74', '74', 19.51368697, 42.83053463);
    $this->stanica = emapaAddress('Željeznička stanica, Kolašin', null, 19.53708195, 42.81964324);
    $this->medjedovica = emapaStreet(100145425, 'Avda Međedovića', [[19.27793517, 42.43512354], [19.27841457, 42.43514461]]);
    $this->branom = emapaStreet(100000494, 'Ulica Branom Botun', [[19.20838187, 42.38806817], [19.208175, 42.38803899], [19.20790642, 42.3880011]]);
});

afterEach(fn () => File::deleteDirectory($this->dir));

/** @param list<list<array<string, mixed>>|string> $lines niz feature-a = jedna ćelija; string = sirova linija */
function writeEmapaFile(string $path, array $lines): void
{
    File::put($path, collect($lines)->map(fn ($line) => is_string($line) ? $line : json_encode([
        'bbox' => '2135107.83,5218072.66,2137334.22,5221087.11',
        'body' => json_encode(['type' => 'FeatureCollection', 'features' => $line], JSON_UNESCAPED_UNICODE),
    ], JSON_UNESCAPED_UNICODE))->implode("\n")."\n");
}

function emapaAddress(string $address, ?string $number, float $lng, float $lat): array
{
    return ['type' => 'Feature', 'geometry' => ['type' => 'Point', 'coordinates' => [$lng, $lat]], 'properties' => ['address' => $address, 'number' => $number]];
}

function emapaStreet(int $id, string $name, array $line): array
{
    return ['type' => 'Feature', 'id' => $id, 'geometry' => ['type' => 'MultiLineString', 'coordinates' => [$line]], 'properties' => ['id' => $id, 'name' => $name]];
}

it('imports addresses and streets from eMapa cells', function (): void {
    writeEmapaFile($this->addressesFile, [[$this->botun, $this->babljak, $this->stanica], [$this->botun, $this->aerodromska], []]);
    writeEmapaFile($this->streetsFile, [[$this->medjedovica, $this->branom], [$this->branom]]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('Uvezeno — fajlova: 2, adresa: 4, ulica: 2, preskočeno: 0.')
        ->assertSuccessful();

    $botun = DB::table('addresses')->where('label', 'Podgorica, Ulica Komunica Botun 45')->sole();
    $babljak = DB::table('addresses')->where('label', 'Babljak 74')->sole();
    $stanica = DB::table('addresses')->where('label', 'Željeznička stanica, Kolašin')->sole();
    $medjedovica = DB::table('streets')->where('id', 100145425)->sole();

    expect(DB::table('addresses')->count())->toBe(4)
        ->and(DB::table('streets')->count())->toBe(2)
        ->and($botun->settlement)->toBe('Podgorica')
        ->and($botun->street)->toBe('Ulica Komunica Botun')
        ->and($botun->house_no)->toBe('45')
        ->and((float) $botun->lat)->toBe(42.381066)
        ->and((float) $botun->lng)->toBe(19.199815)
        ->and($botun->source)->toBe('emapa')
        ->and([$babljak->settlement, $babljak->street, $babljak->house_no])->toBe(['Babljak', 'Babljak', '74'])
        ->and([$stanica->settlement, $stanica->street, $stanica->house_no])->toBe(['Kolašin', 'Željeznička stanica', null])
        ->and($medjedovica->name)->toBe('Avda Međedovića')
        ->and($medjedovica->source)->toBe('emapa')
        ->and(DB::table('addresses')->where('source', '!=', 'emapa')->exists())->toBeFalse()
        ->and(DB::table('streets')->where('source', '!=', 'emapa')->exists())->toBeFalse();
});

it('keeps one row when neighbouring cells repeat a feature', function (): void {
    writeEmapaFile($this->addressesFile, [[$this->botun], [$this->botun], [$this->botun]]);
    writeEmapaFile($this->streetsFile, [[$this->branom], [$this->branom]]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('Uvezeno — fajlova: 2, adresa: 1, ulica: 1, preskočeno: 0.')
        ->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(1)
        ->and(DB::table('streets')->count())->toBe(1);
});

it('rounds the dedup key to 6 decimals', function (): void {
    writeEmapaFile($this->addressesFile, [
        [emapaAddress('Bar, Ronkulska ulica 6,8', '6,8', 19.113988924162634, 42.088974199999996)],
        [emapaAddress('Bar, Ronkulska ulica 6,8', '6,8', 19.11398891, 42.08897421)],
    ]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();

    $address = DB::table('addresses')->sole();

    expect((float) $address->lat)->toBe(42.088974)
        ->and((float) $address->lng)->toBe(19.113989)
        ->and([$address->settlement, $address->street, $address->house_no])->toBe(['Bar', 'Ronkulska ulica', '6,8']);
});

it('stores bulk coordinates as they are, without a 3857 transform', function (): void {
    writeEmapaFile($this->addressesFile, [[$this->botun]]);
    writeEmapaFile($this->streetsFile, [[$this->medjedovica]]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();

    $point = DB::selectOne('select ST_Y(point) as lat, ST_X(point) as lng, ST_SRID(point) as srid from addresses');
    $street = DB::selectOne(
        'select ST_GeometryType(geom) as type, ST_SRID(geom) as srid, ST_X(ST_StartPoint(ST_GeometryN(geom, 1))) as lng, ST_Y(ST_StartPoint(ST_GeometryN(geom, 1))) as lat from streets where id = ?',
        [100145425],
    );

    expect($point->lat)->toEqualWithDelta(42.38106643, 1e-6)
        ->and($point->lng)->toEqualWithDelta(19.19981512, 1e-6)
        ->and($point->srid)->toBe(4326)
        ->and($street->type)->toBe('ST_MultiLineString')
        ->and($street->srid)->toBe(4326)
        ->and($street->lng)->toEqualWithDelta(19.27793517, 1e-6)
        ->and($street->lat)->toEqualWithDelta(42.43512354, 1e-6);
});

it('is idempotent', function (): void {
    writeEmapaFile($this->addressesFile, [[$this->botun, $this->babljak, $this->stanica], [$this->botun, $this->aerodromska], []]);
    writeEmapaFile($this->streetsFile, [[$this->medjedovica, $this->branom], [$this->branom]]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();
    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(4)
        ->and(DB::table('streets')->count())->toBe(2);
});

it('uses the file time as fetched_at', function (): void {
    writeEmapaFile($this->addressesFile, [[$this->botun]]);
    writeEmapaFile($this->streetsFile, [[$this->medjedovica]]);
    touch($this->addressesFile, CarbonImmutable::parse('2026-12-04 02:59:00', 'UTC')->getTimestamp());
    touch($this->streetsFile, CarbonImmutable::parse('2026-12-04 03:10:00', 'UTC')->getTimestamp());

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();

    expect(CarbonImmutable::parse(DB::table('addresses')->value('fetched_at'))->equalTo(CarbonImmutable::parse('2026-12-04 02:59:00', 'UTC')))->toBeTrue()
        ->and(CarbonImmutable::parse(DB::table('streets')->value('fetched_at'))->equalTo(CarbonImmutable::parse('2026-12-04 03:10:00', 'UTC')))->toBeTrue();
});

it('skips broken lines and keeps going', function (): void {
    writeEmapaFile($this->addressesFile, [
        [$this->botun],
        'not json',
        '{"bbox":"0,0,1,1","body":"<html>Just a moment...</html>"}',
        [$this->aerodromska, ['type' => 'Feature', 'geometry' => null, 'properties' => ['address' => 'Bar, 1', 'number' => '1']]],
    ]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('voltis-emapa-test-addresses.ndjson:2')
        ->expectsOutputToContain('voltis-emapa-test-addresses.ndjson:3')
        ->expectsOutputToContain('voltis-emapa-test-addresses.ndjson:4')
        ->expectsOutputToContain('preskočeno: 3.')
        ->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(2);
});

it('does nothing when there are no eMapa files', function (string $suffix): void {
    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir.$suffix])
        ->expectsOutputToContain('Nema eMapa fajlova u')
        ->doesntExpectOutputToContain('Uvezeno')
        ->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(0)
        ->and(DB::table('streets')->count())->toBe(0);
})->with([
    'nepostojeći folder' => ['/nema'],
    'prazan folder' => [''],
]);

it('reads storage/app/emapa by default', function (): void {
    app()->useStoragePath($this->dir);
    File::ensureDirectoryExists($this->dir.'/app/emapa');
    writeEmapaFile($this->dir.'/app/emapa/voltis-emapa-test-addresses.ndjson', [[$this->botun]]);

    $this->artisan('voltis:import-emapa')->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(1);
});

// Stricter checks beyond the plan's list.

it('names the line and reason of every skipped line and feature', function (): void {
    writeEmapaFile($this->addressesFile, [
        '',
        'not json',
        '{"bbox":"0,0,1,1"}',
        '{"bbox":"0,0,1,1","body":"{\"type\":\"Feature\",\"features\":[]}"}',
        '{"bbox":"0,0,1,1","body":"{\"type\":\"FeatureCollection\",\"features\":null}"}',
        [
            $this->botun,
            emapaAddress('   ', '1', 19.2, 42.4),
            ['type' => 'Feature', 'geometry' => ['type' => 'Point', 'coordinates' => ['19.2', '42.4']], 'properties' => ['address' => 'Bar, 1', 'number' => '1']],
            ['type' => 'Feature', 'geometry' => ['type' => 'Point', 'coordinates' => [19.2, 42.4, 0]], 'properties' => ['address' => 'Bar, 2', 'number' => '2']],
            ['type' => 'Feature', 'geometry' => ['type' => 'Point', 'coordinates' => [19.2, 42.4]], 'properties' => ['number' => '3']],
        ],
    ]);
    writeEmapaFile($this->streetsFile, [
        [
            ['type' => 'Feature', 'geometry' => ['type' => 'LineString', 'coordinates' => [[19.2, 42.4], [19.3, 42.5]]], 'properties' => ['id' => 7, 'name' => 'Bokeška']],
            ['type' => 'Feature', 'id' => '8', 'geometry' => ['type' => 'LineString', 'coordinates' => [[19.2, 42.4], [19.3, 42.5]]], 'properties' => ['name' => 'Njegoševa']],
            ['type' => 'Feature', 'id' => 9, 'geometry' => ['type' => 'LineString', 'coordinates' => [[19.2, 42.4], [19.3, 42.5]]], 'properties' => ['name' => null]],
            ['type' => 'Feature', 'id' => 10, 'geometry' => ['type' => 'Point', 'coordinates' => [19.2, 42.4]], 'properties' => ['name' => 'Slobode']],
        ],
    ]);

    $report = app(EmapaBulkImporter::class)->import($this->dir);
    $street = DB::selectOne('select name, ST_GeometryType(geom) as type from streets where id = ?', [7]);

    expect($report->files)->toBe(2)
        ->and($report->addresses)->toBe(1)
        ->and($report->streets)->toBe(1)
        ->and($report->skipped)->toBe([
            'voltis-emapa-test-addresses.ndjson:2 neispravna linija',
            'voltis-emapa-test-addresses.ndjson:3 neispravna linija',
            'voltis-emapa-test-addresses.ndjson:4 neispravna linija',
            'voltis-emapa-test-addresses.ndjson:5 neispravna linija',
            'voltis-emapa-test-addresses.ndjson:6 neispravan feature',
            'voltis-emapa-test-addresses.ndjson:6 neispravan feature',
            'voltis-emapa-test-addresses.ndjson:6 neispravan feature',
            'voltis-emapa-test-addresses.ndjson:6 neispravan feature',
            'voltis-emapa-test-streets.ndjson:1 neispravan feature',
            'voltis-emapa-test-streets.ndjson:1 neispravan feature',
            'voltis-emapa-test-streets.ndjson:1 neispravan feature',
        ])
        ->and(DB::table('addresses')->pluck('label')->all())->toBe(['Podgorica, Ulica Komunica Botun 45'])
        ->and($street->name)->toBe('Bokeška')
        ->and($street->type)->toBe('ST_MultiLineString');
});

it('warns about every skipped line in the command output', function (): void {
    writeEmapaFile($this->addressesFile, [[$this->botun], 'not json', [['type' => 'Feature', 'geometry' => null, 'properties' => ['address' => 'Bar, 1']]]]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('voltis-emapa-test-addresses.ndjson:2 neispravna linija')
        ->expectsOutputToContain('voltis-emapa-test-addresses.ndjson:3 neispravan feature')
        ->expectsOutputToContain('Uvezeno — fajlova: 1, adresa: 1, ulica: 0, preskočeno: 2.')
        ->assertSuccessful();
});

it('ignores files that are not eMapa address or street files', function (): void {
    File::ensureDirectoryExists($this->dir.'/_log');
    File::ensureDirectoryExists($this->dir.'/addresses');
    writeEmapaFile($this->dir.'/_log/voltis-emapa-test-addresses.ndjson', [[$this->botun]]);
    writeEmapaFile($this->dir.'/addresses/voltis-emapa-test-addresses.ndjson', [[$this->botun]]);
    writeEmapaFile($this->dir.'/voltis-emapa-test-buildings.ndjson', [[$this->botun]]);
    writeEmapaFile($this->dir.'/test-addresses.ndjson', [[$this->botun]]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('Nema eMapa fajlova u')
        ->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(0);
});

it('keeps the last version of a repeated feature and updates it on a later import', function (): void {
    $line = [[19.2, 42.4], [19.3, 42.5]];
    writeEmapaFile($this->streetsFile, [[emapaStreet(7, 'Stara', $line)], [emapaStreet(7, 'Nova', $line)]]);
    touch($this->streetsFile, CarbonImmutable::parse('2026-12-04 02:59:00', 'UTC')->getTimestamp());

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();
    $first = DB::table('streets')->sole();

    writeEmapaFile($this->streetsFile, [[emapaStreet(7, 'Novija', $line)]]);
    touch($this->streetsFile, CarbonImmutable::parse('2026-12-05 02:59:00', 'UTC')->getTimestamp());

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])->assertSuccessful();
    $second = DB::table('streets')->sole();

    expect($first->name)->toBe('Nova')
        ->and($second->name)->toBe('Novija')
        ->and(CarbonImmutable::parse($second->fetched_at)->equalTo(CarbonImmutable::parse('2026-12-05 02:59:00', 'UTC')))->toBeTrue();
});

it('updates every column of existing rows with the same key', function (): void {
    $addressId = DB::table('addresses')->insertGetId([
        'label' => 'Podgorica, Ulica Komunica Botun 45',
        'settlement' => 'Stari',
        'street' => 'Stara',
        'house_no' => '1',
        'lat' => 42.381066,
        'lng' => 19.199815,
        'point' => Geo::point(42.38, 19.19),
        'source' => 'test',
        'fetched_at' => CarbonImmutable::parse('2026-01-01 00:00:00', 'UTC'),
    ]);
    DB::table('streets')->insert([
        'id' => 100145425,
        'name' => 'Stara',
        'geom' => Geo::multi(Geo::fromGeoJson(['type' => 'LineString', 'coordinates' => [[19.2, 42.4], [19.3, 42.5]]])),
        'source' => 'test',
        'fetched_at' => CarbonImmutable::parse('2026-01-01 00:00:00', 'UTC'),
    ]);
    writeEmapaFile($this->addressesFile, [[$this->botun]]);
    writeEmapaFile($this->streetsFile, [[$this->medjedovica]]);
    touch($this->addressesFile, CarbonImmutable::parse('2026-12-05 02:59:00', 'UTC')->getTimestamp());
    touch($this->streetsFile, CarbonImmutable::parse('2026-12-05 03:10:00', 'UTC')->getTimestamp());

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('Uvezeno — fajlova: 2, adresa: 1, ulica: 1, preskočeno: 0.')
        ->assertSuccessful();

    $address = DB::selectOne('select id, settlement, street, house_no, source, fetched_at, ST_Y(point) as lat, ST_X(point) as lng from addresses');
    $street = DB::selectOne('select name, source, fetched_at, ST_X(ST_StartPoint(ST_GeometryN(geom, 1))) as lng, ST_Y(ST_StartPoint(ST_GeometryN(geom, 1))) as lat from streets');

    expect(DB::table('addresses')->count())->toBe(1)
        ->and(DB::table('streets')->count())->toBe(1)
        ->and($address->id)->toBe($addressId)
        ->and([$address->settlement, $address->street, $address->house_no, $address->source])->toBe(['Podgorica', 'Ulica Komunica Botun', '45', 'emapa'])
        ->and($address->lat)->toEqualWithDelta(42.38106643, 1e-8)
        ->and($address->lng)->toEqualWithDelta(19.19981512, 1e-8)
        ->and(CarbonImmutable::parse($address->fetched_at)->equalTo(CarbonImmutable::parse('2026-12-05 02:59:00', 'UTC')))->toBeTrue()
        ->and([$street->name, $street->source])->toBe(['Avda Međedovića', 'emapa'])
        ->and($street->lng)->toEqualWithDelta(19.27793517, 1e-8)
        ->and($street->lat)->toEqualWithDelta(42.43512354, 1e-8)
        ->and(CarbonImmutable::parse($street->fetched_at)->equalTo(CarbonImmutable::parse('2026-12-05 03:10:00', 'UTC')))->toBeTrue();
});

it('writes more rows than one upsert chunk', function (): void {
    writeEmapaFile($this->addressesFile, [
        collect(range(1, 1001))->map(fn (int $i): array => emapaAddress("Podgorica, Test {$i}", (string) $i, 19.2 + $i / 1e5, 42.4))->all(),
    ]);
    writeEmapaFile($this->streetsFile, [
        collect(range(1, 201))->map(fn (int $i): array => emapaStreet($i, "Test {$i}", [[19.2, 42.4 + $i / 1e5], [19.3, 42.5]]))->all(),
    ]);

    $this->artisan('voltis:import-emapa', ['--dir' => $this->dir])
        ->expectsOutputToContain('Uvezeno — fajlova: 2, adresa: 1001, ulica: 201, preskočeno: 0.')
        ->assertSuccessful();

    expect(DB::table('addresses')->count())->toBe(1001)
        ->and(DB::table('streets')->count())->toBe(201);
});

it('skips features with coordinates out of range or streets without a line', function (): void {
    writeEmapaFile($this->addressesFile, [
        [
            $this->botun,
            emapaAddress('Bar, 1', '1', 19.2, 1000.5),
            emapaAddress('Bar, 2', '2', -180.5, 42.4),
            emapaAddress('Bar, 3', '3', 19.2, -90.5),
            emapaAddress('Bar, 4', '4', 180, 90),
        ],
        '{"bbox":"0,0,1,1","body":"{\\"type\\":\\"FeatureCollection\\",\\"features\\":[{\\"type\\":\\"Feature\\",\\"geometry\\":{\\"type\\":\\"Point\\",\\"coordinates\\":[1e400,42.4]},\\"properties\\":{\\"address\\":\\"Bar, 5\\",\\"number\\":\\"5\\"}}]}"}',
    ]);
    $street = fn (int $id, array $geometry): array => ['type' => 'Feature', 'id' => $id, 'geometry' => $geometry, 'properties' => ['id' => $id, 'name' => "Ulica {$id}"]];
    writeEmapaFile($this->streetsFile, [[
        $this->medjedovica,
        $street(1, ['type' => 'LineString']),
        $street(2, ['type' => 'LineString', 'coordinates' => []]),
        $street(3, ['type' => 'LineString', 'coordinates' => [[19.2, 42.4]]]),
        $street(4, ['type' => 'MultiLineString', 'coordinates' => []]),
        $street(5, ['type' => 'MultiLineString', 'coordinates' => [[]]]),
        $street(6, ['type' => 'LineString', 'coordinates' => [[19.2, 42.4], [19.3, 142.5]]]),
        $street(7, ['type' => 'MultiLineString', 'coordinates' => [[[19.2, 42.4], ['19.3', 42.5]]]]),
    ]]);

    $report = app(EmapaBulkImporter::class)->import($this->dir);

    expect($report->addresses)->toBe(2)
        ->and($report->streets)->toBe(1)
        ->and($report->skipped)->toBe([
            ...array_fill(0, 3, 'voltis-emapa-test-addresses.ndjson:1 neispravan feature'),
            'voltis-emapa-test-addresses.ndjson:2 neispravan feature',
            ...array_fill(0, 7, 'voltis-emapa-test-streets.ndjson:1 neispravan feature'),
        ])
        ->and(DB::table('addresses')->orderBy('label')->pluck('label')->all())->toBe(['Bar, 4', 'Podgorica, Ulica Komunica Botun 45'])
        ->and(DB::table('streets')->pluck('id')->all())->toBe([100145425]);
});
