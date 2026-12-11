<?php

use App\Contracts\Data\EmapaBuilding;
use App\Contracts\Data\EmapaParcel;
use App\Services\Sources\Emapa\EmapaFeatureMapper;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;

beforeEach(function (): void {
    $this->objekti = json_decode(File::get(base_path('tests/Fixtures/sources/emapa_objekti_at.json')), true);
    Log::spy();
    $this->mapper = app(EmapaFeatureMapper::class);
});

/** The building 2090/144 as the first test expects it; heightM and roofCode may be overridden. */
function expectEmapaBuilding2090(?EmapaBuilding $building, ?float $heightM = 12.0, ?string $roofCode = 'g'): void
{
    expect($building)->toBeInstanceOf(EmapaBuilding::class)
        ->and($building->id)->toBe(173393)
        ->and($building->parcelNo)->toBe('2090/144')
        ->and($building->cadastralMunicipality)->toBe('PODGORICA III')
        ->and($building->municipality)->toBe('Podgorica')
        ->and($building->areaM2)->toBe(159.93)
        ->and($building->heightM)->toBe($heightM)
        ->and($building->roofCode)->toBe($roofCode)
        ->and($building->geometry['type'])->toBe('Polygon')
        // The same points as roof.outline_lonlat in docs/design/data/real-data.json.
        ->and($building->geometry['coordinates'][0][0])->toEqualWithDelta([19.2772361, 42.4323531], 1e-7)
        ->and($building->geometry['coordinates'][0][2])->toEqualWithDelta([19.2772613, 42.4321798], 1e-7);
}

/** A dataset step that gives the feature a geometry of the type with these coordinates. */
function withEmapaGeometry(string $type, mixed $coordinates): Closure
{
    return fn (array $feature): array => [...$feature, 'geometry' => ['type' => $type, 'coordinates' => $coordinates]];
}

it('maps the 2090/144 building from eMapa', function (): void {
    $building = $this->mapper->building($this->objekti);

    expectEmapaBuilding2090($building);

    $ring = $building->geometry['coordinates'][0];

    expect($ring)->toHaveCount(6)
        ->and($ring[0])->toBe($ring[array_key_last($ring)]);
});

it('gives geometry PostGIS measures as the real roof', function (): void {
    $geometry = json_encode($this->mapper->building($this->objekti)->geometry);

    $area = DB::scalar('select ST_Area(ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326), 32634))', [$geometry]);
    $lat = DB::scalar('select ST_Y(ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326)))', [$geometry]);
    $lng = DB::scalar('select ST_X(ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326)))', [$geometry]);

    expect($area)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($lat)->toEqualWithDelta(42.43226, 0.00005)
        ->and($lng)->toEqualWithDelta(19.27724, 0.00005);
});

it('agrees with PostGIS ST_Transform', function (): void {
    $raw = $this->objekti['features'][0]['geometry'];

    $postgis = json_decode(DB::scalar(
        'select ST_AsGeoJSON(ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(?), 3857), 4326), 7)',
        [json_encode($raw)],
    ), true);

    $geometry = $this->mapper->building($this->objekti)->geometry;

    expect($geometry['type'])->toBe($postgis['type'])
        ->and($geometry['coordinates'])->toHaveCount(count($postgis['coordinates']))
        ->and($geometry['coordinates'][0])->toHaveCount(count($postgis['coordinates'][0]))
        ->and($geometry['coordinates'])->toEqualWithDelta($postgis['coordinates'], 1e-7);
});

it('converts a MultiPolygon too', function (): void {
    $polygon = $this->objekti['features'][0]['geometry'];
    $this->objekti['features'][0]['geometry'] = ['type' => 'MultiPolygon', 'coordinates' => [$polygon['coordinates']]];

    $geometry = $this->mapper->building($this->objekti)->geometry;

    expect($geometry['type'])->toBe('MultiPolygon')
        ->and($geometry['coordinates'])->toHaveCount(1)
        ->and($geometry['coordinates'][0][0][0])->toEqualWithDelta([19.2772361, 42.4323531], 1e-7)
        ->and($geometry['coordinates'][0][0][2])->toEqualWithDelta([19.2772613, 42.4321798], 1e-7);
});

it('treats an unknown height or roof code as null', function (string $key, mixed $value, ?float $heightM, ?string $roofCode): void {
    $this->objekti['features'][0]['properties'][$key] = $value;

    expectEmapaBuilding2090($this->mapper->building($this->objekti), $heightM, $roofCode);
})->with([
    'h = null' => ['h', null, null, 'g'],
    'h = 0' => ['h', 0, null, 'g'],
    'h = -3.5' => ['h', -3.5, null, 'g'],
    'h = n/a' => ['h', 'n/a', null, 'g'],
    'hs = prazan' => ['hs', '', 12.0, null],
    'hs = null' => ['hs', null, 12.0, null],
    'hs = razmaci' => ['hs', '  ', 12.0, null],
]);

it('reads a height given as an integer and trims the roof code', function (): void {
    $this->objekti['features'][0]['properties']['h'] = 9;
    $this->objekti['features'][0]['properties']['hs'] = ' r ';

    expectEmapaBuilding2090($this->mapper->building($this->objekti), 9.0, 'r');
});

it('reads Površina with a decimal comma', function (): void {
    $this->objekti['features'][0]['properties']['Površina'] = '159,93';

    expect($this->mapper->building($this->objekti)->areaM2)->toBe(159.93);
});

it('reads Površina given as a number', function (float|int $area, float $expected): void {
    $this->objekti['features'][0]['properties']['Površina'] = $area;

    expect($this->mapper->building($this->objekti)->areaM2)->toBe($expected);
})->with([
    'float' => [159.93, 159.93],
    'int' => [160, 160.0],
]);

it('trims the parcel number, cadastral municipality and municipality', function (): void {
    $this->objekti['features'][0]['properties'] = [
        ...$this->objekti['features'][0]['properties'],
        'Broj_parcele' => ' 2090/144 ',
        'Katastarska_opština' => "PODGORICA III\n",
        'Opština' => '  Podgorica',
    ];

    expectEmapaBuilding2090($this->mapper->building($this->objekti));
});

it('returns null and logs when a required field is missing', function (Closure $break, string $field): void {
    $this->objekti['features'][0] = $break($this->objekti['features'][0]);

    expect($this->mapper->building($this->objekti))->toBeNull();

    Log::shouldHaveReceived('warning')->with('emapa_unexpected_payload', Mockery::type('array'));
    Log::shouldHaveReceived('warning')->once()->with('emapa_unexpected_payload', ['layer' => 'objekti', 'field' => $field]);
})->with([
    'bez id' => [fn (array $feature): array => Arr::except($feature, 'id'), 'id'],
    'bez Broj_parcele' => [fn (array $feature): array => Arr::except($feature, 'properties.Broj_parcele'), 'Broj_parcele'],
    'bez Katastarska_opština' => [fn (array $feature): array => Arr::except($feature, 'properties.Katastarska_opština'), 'Katastarska_opština'],
    'bez Opština' => [fn (array $feature): array => Arr::except($feature, 'properties.Opština'), 'Opština'],
    'bez Površina' => [fn (array $feature): array => Arr::except($feature, 'properties.Površina'), 'Površina'],
    'Površina = abc' => [fn (array $feature): array => array_replace_recursive($feature, ['properties' => ['Površina' => 'abc']]), 'Površina'],
    'geometry = null' => [fn (array $feature): array => [...$feature, 'geometry' => null], 'geometry'],
    'geometry = Point' => [fn (array $feature): array => [...$feature, 'geometry' => ['type' => 'Point', 'coordinates' => [2145932.11, 5225965.48]]], 'geometry'],
    // Stricter cases of the same rules.
    'Površina = 0' => [fn (array $feature): array => array_replace_recursive($feature, ['properties' => ['Površina' => '0']]), 'Površina'],
    'Površina negativna' => [fn (array $feature): array => array_replace_recursive($feature, ['properties' => ['Površina' => -12.5]]), 'Površina'],
    'Površina beskonačna' => [fn (array $feature): array => array_replace_recursive($feature, ['properties' => ['Površina' => '1e400']]), 'Površina'],
    'prazan Broj_parcele' => [fn (array $feature): array => array_replace_recursive($feature, ['properties' => ['Broj_parcele' => '  ']]), 'Broj_parcele'],
    'prazna Opština' => [fn (array $feature): array => array_replace_recursive($feature, ['properties' => ['Opština' => '']]), 'Opština'],
    'bez properties' => [fn (array $feature): array => Arr::except($feature, 'properties'), 'Broj_parcele'],
    'geometry bez coordinates' => [fn (array $feature): array => [...$feature, 'geometry' => ['type' => 'Polygon']], 'geometry'],
    'geometry = prazan Polygon' => [withEmapaGeometry('Polygon', []), 'geometry'],
    'geometry = prazan prsten' => [withEmapaGeometry('Polygon', [[]]), 'geometry'],
    'geometry = neispravne koordinate' => [withEmapaGeometry('Polygon', [[[2145932.11]]]), 'geometry'],
    'geometry = tekst u koordinatama' => [withEmapaGeometry('Polygon', [[['a', 'b']]]), 'geometry'],
    'geometry = null u koordinatama' => [withEmapaGeometry('Polygon', [[[null, null]]]), 'geometry'],
    'geometry = Polygon od jedne tačke' => [withEmapaGeometry('Polygon', [2145932.11, 5225965.48]), 'geometry'],
    'geometry = koordinate kao objekat' => [withEmapaGeometry('Polygon', ['ring' => [[2145932.11, 5225965.48]]]), 'geometry'],
    'geometry = prazan MultiPolygon' => [withEmapaGeometry('MultiPolygon', []), 'geometry'],
    'geometry = MultiPolygon sa koordinatama Polygon-a' => [fn (array $feature): array => [...$feature, 'geometry' => [...$feature['geometry'], 'type' => 'MultiPolygon']], 'geometry'],
]);

it('returns null without a warning for an empty collection', function (): void {
    $empty = ['type' => 'FeatureCollection', 'features' => []];

    expect($this->mapper->building($empty))->toBeNull()
        ->and($this->mapper->parcel($empty))->toBeNull();

    Log::shouldNotHaveReceived('warning');
});

it('maps a parcel', function (): void {
    // Real eMapa answer of 5.12.2026 for 42.43223 / 19.27727.
    $parcele = json_decode(File::get(base_path('tests/Fixtures/sources/emapa_parcele_at.json')), true);

    $parcel = $this->mapper->parcel($parcele);

    expect($parcel)->toBeInstanceOf(EmapaParcel::class)
        ->and($parcel->id)->toBe(570345)
        ->and($parcel->parcelNo)->toBe('2090/144')
        ->and($parcel->cadastralMunicipality)->toBe('PODGORICA III')
        ->and($parcel->municipality)->toBe('Podgorica')
        ->and($parcel->geometry['type'])->toBe('Polygon')
        ->and($parcel->geometry['coordinates'][0][0])->toEqualWithDelta([19.2769701, 42.4322253], 1e-7)
        // The parcel's Površina (575.78) is not mapped: the DTO has no such field.
        ->and($parcel)->not->toHaveProperty('areaM2');

    $contains = DB::scalar(
        'select ST_Contains(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326), ST_SetSRID(ST_MakePoint(19.27724, 42.43226), 4326))',
        [json_encode($parcel->geometry)],
    );

    expect($contains)->toBeTrue();
    Log::shouldNotHaveReceived('warning');
});

it('returns null and logs the parcele layer when a parcel field is missing', function (): void {
    $parcele = json_decode(File::get(base_path('tests/Fixtures/sources/emapa_parcele_at.json')), true);
    unset($parcele['features'][0]['properties']['Katastarska_opština']);

    expect($this->mapper->parcel($parcele))->toBeNull();

    Log::shouldHaveReceived('warning')->once()->with('emapa_unexpected_payload', ['layer' => 'parcele', 'field' => 'Katastarska_opština']);
});

it('maps a parcel without Površina', function (): void {
    $parcele = json_decode(File::get(base_path('tests/Fixtures/sources/emapa_parcele_at.json')), true);
    unset($parcele['features'][0]['properties']['Površina']);

    expect($this->mapper->parcel($parcele))->toBeInstanceOf(EmapaParcel::class);

    Log::shouldNotHaveReceived('warning');
});

it('maps only the first feature', function (): void {
    $second = $this->objekti['features'][0];
    $second['id'] = 1;
    $this->objekti['features'][] = $second;

    expect($this->mapper->building($this->objekti)->id)->toBe(173393);
});
