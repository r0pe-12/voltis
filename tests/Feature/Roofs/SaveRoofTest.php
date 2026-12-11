<?php

use App\Jobs\FetchHourlySeries;
use App\Models\Assessment;
use App\Models\Roof;
use App\Models\User;
use App\Services\SavedRoofs\RoofFromAssessment;
use App\Services\SavedRoofs\SavedRoof;
use Database\Seeders\ParametersSeeder;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Tests\Feature\Roofs\RoofsFixtures;

/**
 * POST /api/roofs saves a roof from an assessment, never from numbers the
 * browser sends: the outline, tilt, aspect, kWp and horizon come from the
 * stored assessment, the same assessment saved twice is one roof and a new
 * roof starts the series fetch once.
 */
beforeEach(function (): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);
});

it('saves a roof from an assessment', function (): void {
    $user = User::factory()->create();
    $assessment = RoofsFixtures::assessment();

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expectMatchesContract($response, 'roof.json');
    $roof = $user->roofs()->sole();
    expect($response->json('id'))->toBe($roof->id)
        ->and([$roof->roof_type, $roof->building_type, $roof->phases, $roof->has_discount])->toBe(['gable', 'house', 3, false])
        ->and($roof->tilt_deg)->toEqualWithDelta(30, 0.001)
        ->and($roof->aspect_deg)->toEqualWithDelta(54, 0.001)
        ->and($roof->kwp)->toEqualWithDelta(3.9, 0.001)
        ->and($roof->connection_kw)->toEqualWithDelta(11, 0.001)
        ->and($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($roof->horizon_json)->toHaveCount(36)
        ->and($roof->horizon_json[0])->toEqualWithDelta(3.8, 0.001)
        ->and($roof->grid_cell)->toBe('42.4375_19.2875')
        ->and($roof->is_showcase)->toBeFalse()
        ->and($roof->label)->toBe('Krov 1')
        ->and($assessment->fresh()->roof_id)->toBe($roof->id);
    Queue::assertPushed(FetchHourlySeries::class, 1);
});

it('returns the same roof when the assessment is saved twice', function (): void {
    $user = User::factory()->create();
    $assessment = RoofsFixtures::assessment();

    $first = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);
    $second = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $first->assertCreated();
    $second->assertOk();
    expectMatchesContract($second, 'roof.json');
    expect($second->json('id'))->toBe($first->json('id'))
        ->and(Roof::count())->toBe(1)
        ->and(Assessment::count())->toBe(1);
    Queue::assertPushed(FetchHourlySeries::class, 1);
});

it('saves a copy when another user already saved the assessment', function (): void {
    $firstUser = User::factory()->create();
    $secondUser = User::factory()->create();
    $assessment = RoofsFixtures::assessment();
    $firstRoof = RoofsFixtures::roofFromAssessment($firstUser, $assessment);

    $response = $this->actingAs($secondUser)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $secondRoof = $secondUser->roofs()->sole();
    $copy = Assessment::query()->whereKeyNot($assessment->id)->sole();
    expect(Assessment::count())->toBe(2)
        ->and($assessment->fresh()->roof_id)->toBe($firstRoof->id)
        ->and($copy->roof_id)->toBe($secondRoof->id)
        ->and($copy->kwh_year)->toEqualWithDelta(4994, 0.001)
        ->and($secondRoof->id)->not->toBe($firstRoof->id)
        ->and($response->json('id'))->toBe($secondRoof->id)
        ->and($response->json('assessment.id'))->toBe($copy->id)
        ->and($firstUser->roofs()->count())->toBe(1);
    Queue::assertPushed(FetchHourlySeries::class, 2);
});

it('returns the same roof when another user\'s assessment is saved twice', function (): void {
    $firstUser = User::factory()->create();
    $secondUser = User::factory()->create();
    $assessment = RoofsFixtures::assessment();
    RoofsFixtures::roofFromAssessment($firstUser, $assessment);
    Queue::fake();

    $first = $this->actingAs($secondUser)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);
    $second = $this->actingAs($secondUser)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $first->assertCreated();
    $second->assertOk();
    expectMatchesContract($second, 'roof.json');
    $secondRoof = $secondUser->roofs()->sole();
    expect($second->json('id'))->toBe($first->json('id'))
        ->and($second->json('id'))->toBe($secondRoof->id)
        ->and(Assessment::count())->toBe(2)
        ->and(Assessment::query()->whereKeyNot($assessment->id)->sole()->roof_id)->toBe($secondRoof->id);
    Queue::assertPushed(FetchHourlySeries::class, 1);
});

it('takes the outline from the overture building', function (): void {
    $user = User::factory()->create();
    RoofsFixtures::insertBuilding('08b1e5a3d4c2ffff0200', RoofsFixtures::outline());
    $assessment = RoofsFixtures::assessment(['inputs.polygon' => null, 'inputs.building_id' => '08b1e5a3d4c2ffff0200']);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $roof = $user->roofs()->sole();
    expect($roof->building_id)->toBe('08b1e5a3d4c2ffff0200')
        ->and($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02);
});

it('keeps the part of a multipolygon outline under the assessed point', function (): void {
    $user = User::factory()->create();
    $assessment = RoofsFixtures::assessment(['inputs.polygon' => [
        'type' => 'MultiPolygon',
        // The larger part lies away from the assessed point, so "largest" does not pick the roof.
        'coordinates' => [RoofsFixtures::squareAwayFromTheRoof()['coordinates'], RoofsFixtures::outline()['coordinates']],
    ]]);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $roof = $user->roofs()->sole();
    expect($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($roof->grid_cell)->toBe('42.4375_19.2875')
        ->and($response->json('geometry.type'))->toBe('Polygon');
});

it('keeps the larger part when two parts lie under the assessed point', function (): void {
    $user = User::factory()->create();
    // Two squares that touch only at the assessed point (42.43226 / 19.27724), so the
    // repair keeps them apart and both lie at distance 0: one of 0.0001° (about 90 m²)
    // to the north-east and one of 0.001° (about 9,100 m²) to the south-west.
    $smallSquare = [[
        [19.27724, 42.43226], [19.27734, 42.43226], [19.27734, 42.43236], [19.27724, 42.43236], [19.27724, 42.43226],
    ]];
    $largeSquare = [[
        [19.27624, 42.43126], [19.27724, 42.43126], [19.27724, 42.43226], [19.27624, 42.43226], [19.27624, 42.43126],
    ]];
    $assessment = RoofsFixtures::assessment(['inputs.polygon' => [
        'type' => 'MultiPolygon',
        'coordinates' => [$smallSquare, $largeSquare],
    ]]);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expect($user->roofs()->sole()->area_m2)->toBeGreaterThan(8500)->toBeLessThan(9700);
});

it('repairs a drawn outline that is not a valid polygon', function (array $ring): void {
    $user = User::factory()->create();
    $assessment = RoofsFixtures::assessment(['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => [$ring]]]);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $roof = $user->roofs()->sole();
    expect(DB::selectOne('select ST_IsValid(geom) as valid from roofs where id = ?', [$roof->id])->valid)->toBeTrue()
        ->and($roof->area_m2)->toBeGreaterThan(1);
})->with([
    // Two triangles meeting at 19.2773 / 42.43225; the assessed point lies in the western one.
    'bowtie' => [[[19.2771, 42.4321], [19.2775, 42.4324], [19.2775, 42.4321], [19.2771, 42.4324], [19.2771, 42.4321]]],
    'unclosed ring' => [fn (): array => array_slice(RoofsFixtures::outline()['coordinates'][0], 0, -1)],
]);

it('saves a drawn outline with heights as a flat outline', function (): void {
    $user = User::factory()->create();
    $ring = array_map(fn (array $position): array => [...$position, 12], RoofsFixtures::outline()['coordinates'][0]);
    $assessment = RoofsFixtures::assessment(['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => [$ring]]]);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expect($user->roofs()->sole()->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02);
});

it('takes the outline from the eMapa building', function (): void {
    $user = User::factory()->create();
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::outline());
    $assessment = RoofsFixtures::assessment(['inputs.polygon' => null, 'inputs.emapa_building_id' => 173393]);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $roof = $user->roofs()->sole();
    expect($roof->emapa_building_id)->toBe(173393)
        ->and($roof->building_id)->toBeNull()
        ->and($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02);
});

it('keeps the drawn outline of an eMapa building', function (): void {
    $user = User::factory()->create();
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::squareAwayFromTheRoof());
    $assessment = RoofsFixtures::assessment(['inputs.emapa_building_id' => 173393]);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $roof = $user->roofs()->sole();
    expect($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($roof->emapa_building_id)->toBe(173393);
});

it('keeps the drawn outline of an overture building', function (): void {
    $user = User::factory()->create();
    RoofsFixtures::insertBuilding('08b1e5a3d4c2ffff0200', RoofsFixtures::squareAwayFromTheRoof());
    $assessment = RoofsFixtures::assessment(['inputs.building_id' => '08b1e5a3d4c2ffff0200']);

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    $roof = $user->roofs()->sole();
    expect($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($roof->building_id)->toBe('08b1e5a3d4c2ffff0200');
});

it('links the eMapa building under the roof', function (): void {
    $user = User::factory()->create();
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::outline());
    $assessment = RoofsFixtures::assessment();

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expect($user->roofs()->sole()->emapa_building_id)->toBe(173393);
});

it('leaves the eMapa building empty when none lies under the roof', function (): void {
    $user = User::factory()->create();
    RoofsFixtures::insertEmapaBuilding(173393, RoofsFixtures::squareAwayFromTheRoof());
    $assessment = RoofsFixtures::assessment();

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expect($user->roofs()->sole()->emapa_building_id)->toBeNull();
});

it('refuses an assessment that cannot become a roof', function (array $changes): void {
    $assessment = RoofsFixtures::assessment($changes);

    $response = $this->actingAs(User::factory()->create())->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertUnprocessable();
    expect($response->json('errors.assessment_id.0'))->toBe('Ova procjena ne može da se sačuva kao krov.')
        ->and(Roof::count())->toBe(0)
        ->and($assessment->fresh()->roof_id)->toBeNull();
    Queue::assertNothingPushed();
})->with([
    'no outline' => [['inputs.polygon' => null]],
    'unknown overture building' => [['inputs.polygon' => null, 'inputs.building_id' => 'nepostoji']],
    'unknown eMapa building' => [['inputs.polygon' => null, 'inputs.emapa_building_id' => 999999]],
    'point instead of a polygon' => [['inputs.polygon' => ['type' => 'Point', 'coordinates' => [19.27, 42.43]]]],
    'polygon of one point' => [['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => [[[19.27, 42.43]]]]]],
    'horizon of 35 values' => [fn (): array => ['horizon.combined' => array_slice(RoofsFixtures::terrain(), 0, 35)]],
    'zero kWp' => [['kwp' => 0]],
    'unknown roof type' => [['inputs.roof_type' => 'dome']],
    // Stricter guards beyond the plan's list.
    'empty polygon' => [['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => []]]],
    'polygon that is not GeoJSON' => [['inputs.polygon' => 'not a polygon']],
    'malformed polygon coordinates' => [['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => 'abc']]],
    'outline that repairs to nothing' => [['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => [[
        [19.2772, 42.4322], [19.2773, 42.4322], [19.2774, 42.4322], [19.2772, 42.4322],
    ]]]]],
    'numeric overture building id' => [['inputs.polygon' => null, 'inputs.building_id' => 5]],
    'missing connection power' => [['inputs.connection_kw' => null]],
    'two and a half phases' => [['inputs.phases' => 2]],
    'horizon with a missing value' => [fn (): array => ['horizon.combined' => [...array_slice(RoofsFixtures::terrain(), 0, 35), null]]],
    'tilt above 90°' => [['tilt_deg' => 91]],
    'aspect beyond 180°' => [['aspect_deg' => -181]],
]);

it('logs why an assessment cannot become a roof', function (): void {
    Log::spy();
    $assessment = RoofsFixtures::assessment(['inputs.roof_type' => 'dome']);

    $this->actingAs(User::factory()->create())
        ->postJson('/api/roofs', ['assessment_id' => $assessment->id])
        ->assertUnprocessable();

    Log::shouldHaveReceived('warning')->once()->withArgs(
        fn (string $message, array $context): bool => $message === 'roofs.unsavable_assessment'
            && $context['assessment_id'] === $assessment->id
            && is_string($context['reason'])
            && str_contains($context['reason'], 'roof_type'),
    );
});

it('validates the assessment id', function (array $body): void {
    $response = $this->actingAs(User::factory()->create())->postJson('/api/roofs', $body);

    $response->assertUnprocessable()->assertJsonValidationErrors(['assessment_id']);
    expect(Roof::count())->toBe(0);
    Queue::assertNothingPushed();
})->with([
    [[]],
    [['assessment_id' => 'abc']],
    [['assessment_id' => '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61']],
    // Stricter guards beyond the plan's list.
    [['assessment_id' => ['0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61']]],
    [['assessment_id' => 123]],
]);

it('treats an assessment id that is not a uuid as unknown', function (): void {
    $user = User::factory()->create();

    expect(fn (): SavedRoof => app(RoofFromAssessment::class)->save($user, 'abc'))
        ->toThrow(ModelNotFoundException::class);
    expect(Roof::count())->toBe(0);
});

it('names the assessment field in Montenegrin', function (): void {
    $response = $this->actingAs(User::factory()->create())->postJson('/api/roofs', []);

    $response->assertUnprocessable()->assertJsonValidationErrors(['assessment_id' => 'Polje procjena je obavezno.']);
});

it('requires a session to save', function (): void {
    $assessment = RoofsFixtures::assessment();

    $response = $this->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertUnauthorized();
    expect(Roof::count())->toBe(0);
    Queue::assertNothingPushed();
});
