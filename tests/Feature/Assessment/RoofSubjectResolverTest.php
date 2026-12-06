<?php

use App\Services\Assessment\AssessInputData;
use App\Services\Assessment\AssessmentMessages;
use App\Services\Assessment\RoofSubjectResolver;
use Database\Seeders\ParametersSeeder;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\Feature\Assessment\Support\AssessFixtures;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

it('takes outline, cadastral area and height from eMapa', function () {
    AssessFixtures::insertShowcaseEmapa();

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => null, 'emapa_building_id' => 173393]));

    expect($subject->outlineSource)->toBe('emapa')
        ->and($subject->cadastralAreaM2)->toBe(159.93)
        ->and($subject->roofHeightM)->toBe(12.0)
        ->and($subject->roofHeightSrc)->toBe('emapa')
        ->and($subject->excludeBuildingKey)->toBe('emapa:173393')
        ->and($subject->polygon['type'])->toBe('MultiPolygon')
        ->and($subject->roofDirectionDeg)->toBeNull()
        ->and($subject->emapaBuildingId)->toBe(173393)
        ->and($subject->buildingId)->toBeNull();
});

it('takes the outline, ridge and height from Overture', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => null, 'building_id' => 'ovt-1']));

    expect($subject->outlineSource)->toBe('overture')
        ->and($subject->cadastralAreaM2)->toBeNull()
        ->and($subject->roofDirectionDeg)->toBe(280.0)
        ->and($subject->roofHeightM)->toBe(9.0)
        ->and($subject->roofHeightSrc)->toBe('overture')
        ->and($subject->excludeBuildingKey)->toBe('overture:ovt-1')
        ->and($subject->polygon['type'])->toBe('MultiPolygon')
        ->and($subject->buildingId)->toBe('ovt-1')
        ->and($subject->emapaBuildingId)->toBeNull();
});

it('derives the height from floors', function () {
    AssessFixtures::insertOverture('ovt-2', AssessFixtures::showcasePolygon(), null, 4, null);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => null, 'building_id' => 'ovt-2']));

    expect($subject->roofHeightM)->toBe(12.0)
        ->and($subject->roofHeightSrc)->toBe('param:floor_height')
        ->and($subject->roofDirectionDeg)->toBeNull();
});

it('falls through to the next height when one is not above zero', function (?float $emapaHeightM, ?float $overtureHeightM, ?int $numFloors, ?float $floorHeightM, float $roofHeightM, string $roofHeightSrc) {
    AssessFixtures::insertShowcaseEmapa();
    DB::table('buildings_emapa')->where('id', 173393)->update(['height_m' => $emapaHeightM]);
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), $overtureHeightM, $numFloors, null);
    AssessFixtures::setParameter('floor_height', $floorHeightM, $floorHeightM === null);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input([
        'polygon' => null,
        'building_id' => 'ovt-1',
        'emapa_building_id' => 173393,
    ]));

    expect($subject->roofHeightM)->toBe($roofHeightM)
        ->and($subject->roofHeightSrc)->toBe($roofHeightSrc);
})->with([
    'eMapa height 0 to Overture' => [0.0, 9.0, 3, 3.0, 9.0, 'overture'],
    'eMapa height null to Overture' => [null, 9.0, 3, 3.0, 9.0, 'overture'],
    'eMapa height below 0 to Overture' => [-1.0, 9.0, 3, 3.0, 9.0, 'overture'],
    'Overture height 0 to floors' => [0.0, 0.0, 4, 3.0, 12.0, 'param:floor_height'],
    'Overture height null to floors' => [null, null, 4, 3.0, 12.0, 'param:floor_height'],
    'zero floors to the assumed height' => [null, null, 0, 3.0, 6.0, 'param:assumed_building_height'],
    'unknown floors to the assumed height' => [null, 0.0, null, 3.0, 6.0, 'param:assumed_building_height'],
    'floor height without a value to the assumed height' => [null, null, 4, null, 6.0, 'param:assumed_building_height'],
]);

it('refuses a polygon that is not a GeoJSON object', function (mixed $polygon) {
    expect(fn () => AssessInputData::fromArray(AssessFixtures::request(['polygon' => $polygon])))
        ->toThrow(InvalidArgumentException::class, 'The polygon must be a GeoJSON object or null.');
})->with([
    'WKT text' => ['POLYGON((19.26 42.44, 19.2601 42.44, 19.2601 42.4401, 19.26 42.44))'],
    'a number' => [42],
]);

it('prefers the eMapa outline and height when both ids are given', function () {
    AssessFixtures::insertShowcaseEmapa();
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input([
        'polygon' => null,
        'building_id' => 'ovt-1',
        'emapa_building_id' => 173393,
    ]));

    expect($subject->outlineSource)->toBe('emapa')
        ->and($subject->roofDirectionDeg)->toBe(280.0)
        ->and($subject->roofHeightM)->toBe(12.0)
        ->and($subject->roofHeightSrc)->toBe('emapa')
        ->and($subject->cadastralAreaM2)->toBe(159.93)
        ->and($subject->excludeBuildingKey)->toBe('emapa:173393');
});

it('keeps the sent outline of an eMapa building', function () {
    AssessFixtures::insertShowcaseEmapa();

    $subject = app(RoofSubjectResolver::class)->resolve(AssessInputData::fromArray(AssessFixtures::contractRequest()));

    expect($subject->outlineSource)->toBe('user')
        ->and($subject->polygon)->toEqual(AssessFixtures::contractRequest()['polygon'])
        ->and($subject->polygon['type'])->toBe('Polygon')
        ->and($subject->cadastralAreaM2)->toBe(159.93)
        ->and($subject->roofHeightM)->toBe(12.0)
        ->and($subject->roofHeightSrc)->toBe('emapa')
        ->and($subject->excludeBuildingKey)->toBe('emapa:173393');
});

it('keeps a sent square for an eMapa building with its cadastral area and height', function () {
    AssessFixtures::insertShowcaseEmapa();
    $square = AssessFixtures::square(42.43226, 19.27724, 8);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => $square, 'emapa_building_id' => 173393]));

    expect($subject->polygon)->toBe($square)
        ->and($subject->outlineSource)->toBe('user')
        ->and($subject->cadastralAreaM2)->toBe(159.93)
        ->and($subject->roofHeightM)->toBe(12.0)
        ->and($subject->roofHeightSrc)->toBe('emapa')
        ->and($subject->excludeBuildingKey)->toBe('emapa:173393');
});

it('gives a drawn roof the assumed height while the table has one', function () {
    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input());

    expect($subject->outlineSource)->toBe('user')
        ->and($subject->roofHeightM)->toBe(6.0)
        ->and($subject->roofHeightSrc)->toBe('param:assumed_building_height')
        ->and($subject->excludeBuildingKey)->toBeNull();

    AssessFixtures::setParameter('assumed_building_height', null, true);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input());

    expect($subject->roofHeightM)->toBeNull()
        ->and($subject->roofHeightSrc)->toBeNull();
});

it('keeps a drawn outline without any building as the user\'s', function () {
    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input());

    expect($subject->polygon)->toBe(AssessFixtures::showcasePolygon())
        ->and($subject->outlineSource)->toBe('user')
        ->and($subject->roofDirectionDeg)->toBeNull()
        ->and($subject->cadastralAreaM2)->toBeNull()
        ->and($subject->buildingId)->toBeNull()
        ->and($subject->emapaBuildingId)->toBeNull()
        ->and($subject->excludeBuildingKey)->toBeNull();
});

it('stores exactly the AssessRequest body', function () {
    $body = AssessFixtures::contractRequest();
    $stored = AssessInputData::toArray(AssessInputData::fromArray($body));

    expect(array_keys($stored))->toEqualCanonicalizing(array_keys($body))
        ->and(array_keys($stored['consumption']))->toEqualCanonicalizing(array_keys($body['consumption']))
        ->and(array_keys($stored['overrides']))->toEqualCanonicalizing(array_keys($body['overrides']))
        ->and($stored)->toEqual($body);
});

it('normalizes input for storage and comparison', function () {
    expect(AssessInputData::toArray(AssessFixtures::input(['overrides' => null]))['overrides'])
        ->toBe(['kwp' => null, 'price_per_kwp' => null, 'usable_factor' => null, 'panel_wp_per_m2' => null]);

    $in = AssessFixtures::input();
    $stored = AssessInputData::toArray($in);

    expect($stored['connection_kw'])->toBe(11.0)
        ->and($stored['phases'])->toBe(3)
        ->and(AssessInputData::toArray(AssessInputData::fromArray($stored)))->toBe($stored)
        ->and(array_keys($stored))->toBe([
            'building_id', 'emapa_building_id', 'polygon', 'roof_type', 'tilt_deg', 'aspect_deg',
            'consumption', 'connection_kw', 'phases', 'has_discount', 'building_type', 'overrides',
        ])
        ->and(array_keys($stored['consumption']))->toBe(['kind', 'value', 'values'])
        ->and(array_keys($stored['overrides']))->toBe(['kwp', 'price_per_kwp', 'usable_factor', 'panel_wp_per_m2']);

    $monthly = AssessInputData::toArray(AssessFixtures::input(['consumption' => [
        'kind' => 'kwh_monthly',
        'value' => null,
        'values' => [600, 600, 600, 600, 600, 600, 200, 200, 200, 200, 200, 200],
    ]]));

    expect($monthly['consumption'])->toBe([
        'kind' => 'kwh_monthly',
        'value' => null,
        'values' => [600.0, 600.0, 600.0, 600.0, 600.0, 600.0, 200.0, 200.0, 200.0, 200.0, 200.0, 200.0],
    ]);
});

it('takes the sent outline of an Overture building part with its ridge and height', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);
    $part = AssessFixtures::square(42.43226, 19.27724, 8);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => $part, 'building_id' => 'ovt-1']));

    expect($subject->polygon)->toBe($part)
        ->and($subject->outlineSource)->toBe('overture')
        ->and($subject->roofDirectionDeg)->toBe(280.0)
        ->and($subject->roofHeightM)->toBe(9.0)
        ->and($subject->roofHeightSrc)->toBe('overture')
        ->and($subject->cadastralAreaM2)->toBeNull()
        ->and($subject->buildingId)->toBe('ovt-1')
        ->and($subject->emapaBuildingId)->toBeNull()
        ->and($subject->excludeBuildingKey)->toBe('overture:ovt-1');
});

it('rejects a sent outline that misses its Overture building even when it lies on another one', function () {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);
    AssessFixtures::insertOverture('ovt-2', AssessFixtures::square(42.44, 19.26, 8), 9.0, 3, 280.0);
    $elsewhere = AssessFixtures::square(42.44, 19.26, 8);

    expect(fn () => app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => $elsewhere, 'building_id' => 'ovt-1'])))
        ->toThrow(function (ValidationException $e) {
            expect($e->errors())->toBe(['polygon' => ['Obris krova nije ispravan. Nacrtaj krov ponovo.']]);
        });

    expect(app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => $elsewhere, 'building_id' => 'ovt-2']))->outlineSource)
        ->toBe('overture');
});

it('takes the eMapa area, height and key for an Overture part of an eMapa building', function () {
    AssessFixtures::insertShowcaseEmapa();
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);
    $part = AssessFixtures::square(42.43226, 19.27724, 8);

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input([
        'polygon' => $part,
        'building_id' => 'ovt-1',
        'emapa_building_id' => 173393,
    ]));

    expect($subject->polygon)->toBe($part)
        ->and($subject->outlineSource)->toBe('overture')
        ->and($subject->roofDirectionDeg)->toBe(280.0)
        ->and($subject->cadastralAreaM2)->toBe(159.93)
        ->and($subject->roofHeightM)->toBe(12.0)
        ->and($subject->roofHeightSrc)->toBe('emapa')
        ->and($subject->excludeBuildingKey)->toBe('emapa:173393');
});

it('checks an unclosed or crossed Overture part without a database error', function (array $ring) {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);
    $part = ['type' => 'Polygon', 'coordinates' => [$ring]];

    $subject = app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => $part, 'building_id' => 'ovt-1']));

    expect($subject->polygon)->toBe($part)
        ->and($subject->outlineSource)->toBe('overture');
})->with([
    'unclosed ring' => [[[19.2772361, 42.4323531], [19.2773565, 42.4322291], [19.2772613, 42.4321798]]],
    'bow tie' => [[[19.2772, 42.4322], [19.2773, 42.4323], [19.2773, 42.4322], [19.2772, 42.4323], [19.2772, 42.4322]]],
]);

it('rejects an outline it cannot check before reaching PostGIS', function (array $polygon) {
    AssessFixtures::insertOverture('ovt-1', AssessFixtures::showcasePolygon(), 9.0, 3, 280.0);
    $queries = 0;
    DB::listen(function () use (&$queries) {
        $queries++;
    });

    foreach ([[], ['building_id' => 'ovt-1']] as $building) {
        expect(fn () => app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => $polygon, ...$building])))
            ->toThrow(function (ValidationException $e) {
                expect($e->errors())->toBe(['polygon' => ['Obris krova nije ispravan. Nacrtaj krov ponovo.']]);
            });
    }

    expect($queries)->toBe(0);
})->with([
    'outside the import box' => [AssessFixtures::square(45.0, 15.0, 8)],
    'latitude over 90' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 91.0], [19.2601, 42.4401], [19.26, 42.44]]]]],
    'text coordinates' => [['type' => 'Polygon', 'coordinates' => [[['19.26', '42.44'], [19.2601, 42.44], [19.2601, 42.4401], ['19.26', '42.44']]]]],
    'a ring of numbers' => [['type' => 'Polygon', 'coordinates' => [[19.26, 42.44, 19.2601, 42.44]]]],
    'a point' => [['type' => 'Point', 'coordinates' => [19.26, 42.44]]],
    'no coordinates' => [['type' => 'Polygon']],
    'too many points' => [['type' => 'Polygon', 'coordinates' => [array_fill(0, 50_001, [19.27724, 42.43226])]]],
]);

it('rejects a request without outline and building', function () {
    expect(fn () => app(RoofSubjectResolver::class)->resolve(AssessFixtures::input(['polygon' => null])))
        ->toThrow(function (ValidationException $e) {
            expect($e->errors())->toBe(['polygon' => ['Obris krova nije ispravan. Nacrtaj krov ponovo.']]);
        });
});

it('does not know a building that is not stored', function (array $changes) {
    expect(fn () => app(RoofSubjectResolver::class)->resolve(AssessFixtures::input($changes)))
        ->toThrow(ModelNotFoundException::class);
})->with([
    'Overture' => [['polygon' => null, 'building_id' => 'nema']],
    'eMapa' => [['polygon' => null, 'emapa_building_id' => 999999]],
    'Overture with an outline' => [['building_id' => 'nema']],
    'eMapa with an outline' => [['emapa_building_id' => 999999]],
]);

it('keeps the user-facing texts exact', function () {
    expect(AssessmentMessages::CONSUMPTION_NOT_CONVERTIBLE)->toBe('Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.')
        ->and(AssessmentMessages::CONSUMPTION_NOT_POSITIVE)->toBe('Potrošnja mora biti veća od 0 kWh godišnje.')
        ->and(AssessmentMessages::INVALID_OUTLINE)->toBe('Obris krova nije ispravan. Nacrtaj krov ponovo.')
        ->and(AssessmentMessages::PVGIS_UNAVAILABLE)->toBe('PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Pokušaj ponovo za nekoliko minuta.')
        ->and(AssessmentMessages::NO_RECOMMENDED_POWER)->toBe('Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.');
});
