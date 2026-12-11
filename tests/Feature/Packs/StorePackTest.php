<?php

use App\Models\DocumentPack;
use App\Models\User;
use App\Services\Packs\PackStep;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Packs\Support\PackFixtures;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
});

it('creates a pack record for an eligible assessment', function (): void {
    $assessment = PackFixtures::eligibleAssessment();
    $response = $this->actingAs(User::factory()->create())
        ->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expectMatchesContract($response, 'pack-record.json');
    expect(array_keys($response->json('step_status')))->toBe(PackStep::keys())
        ->and(array_unique($response->json('step_status')))->toBe(['submit_request' => 'todo'])
        ->and($response->json('dates'))->toBe(PackStep::initialDates())
        ->and($response->json('created_at'))->toBe('2026-12-04T10:00:00Z')
        ->and($response->json('assessment_id'))->toBe($assessment->id);
});

it('returns the same record for the same assessment', function (): void {
    $assessment = PackFixtures::eligibleAssessment();
    $user = User::factory()->create();

    $first = $this->actingAs($user)->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id]);
    $second = $this->actingAs($user)->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id]);

    $first->assertCreated();
    $second->assertOk();
    expect($second->json('id'))->toBe($first->json('id'))
        ->and(DocumentPack::count())->toBe(1);
});

it('refuses an assessment without a pack', function (): void {
    $assessment = PackFixtures::eligibleAssessment(['pack_eligible' => false]);

    $response = $this->actingAs(User::factory()->create())
        ->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id]);

    $response->assertUnprocessable();
    expect($response->json('errors.assessment_id.0'))->toBe('Za ovu procjenu paket dokumenata nije dostupan.')
        ->and(DocumentPack::count())->toBe(0);
});

it('refuses unknown and malformed assessment ids', function (): void {
    $user = User::factory()->create();

    $unknown = $this->actingAs($user)->postJson(route('api.packs.store'), ['assessment_id' => (string) Str::uuid()]);
    $malformed = $this->actingAs($user)->postJson(route('api.packs.store'), ['assessment_id' => 'abc']);

    $unknown->assertUnprocessable();
    expect($unknown->json('errors.assessment_id.0'))->toBe('Procjena ne postoji.');
    $malformed->assertUnprocessable()->assertJsonValidationErrors('assessment_id');
});

it('never stores personal data sent by the browser', function (): void {
    $assessment = PackFixtures::eligibleAssessment();

    $response = $this->actingAs(User::factory()->create())->postJson(route('api.packs.store'), [
        'assessment_id' => $assessment->id,
        'jmb' => '0101990210005',
        'last_name' => 'Đurović',
        'address' => 'Ulica Slobode 12',
    ]);

    $response->assertCreated();
    $row = json_encode(DB::table('document_packs')->sole(), JSON_UNESCAPED_UNICODE);

    foreach (['0101990210005', 'Đurović', 'Ulica Slobode'] as $personal) {
        expect($row)->not->toContain($personal)
            ->and($response->getContent())->not->toContain($personal);
    }
});

it('requires login to create', function (): void {
    $assessment = PackFixtures::eligibleAssessment();

    $this->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id])->assertUnauthorized();
});
