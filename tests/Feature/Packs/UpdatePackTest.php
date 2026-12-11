<?php

use App\Models\User;
use Tests\Feature\Packs\Support\PackFixtures;

it('marks a step done with its date and keeps the others', function (): void {
    $user = User::factory()->create();
    $pack = PackFixtures::pack($user, PackFixtures::eligibleAssessment());

    $response = $this->actingAs($user)->patchJson(route('api.packs.update', $pack->id), [
        'step_status' => ['submit_request' => 'done'],
        'dates' => ['submit_request' => '2026-12-04'],
    ]);

    $response->assertOk();
    expectMatchesContract($response, 'pack-record.json');
    expect($response->json('step_status.submit_request'))->toBe('done')
        ->and($response->json('step_status.technical_conditions'))->toBe('todo')
        ->and($response->json('dates.submit_request'))->toBe('2026-12-04')
        ->and($response->json('dates.installation'))->toBeNull()
        ->and($pack->refresh()->step_status['submit_request'])->toBe('done');
});

it('clears a date with null', function (): void {
    $user = User::factory()->create();
    $pack = PackFixtures::pack($user, PackFixtures::eligibleAssessment());
    $this->actingAs($user)->patchJson(route('api.packs.update', $pack->id), [
        'step_status' => ['submit_request' => 'done'],
        'dates' => ['submit_request' => '2026-12-04'],
    ])->assertOk();

    $response = $this->actingAs($user)->patchJson(route('api.packs.update', $pack->id), [
        'dates' => ['submit_request' => null],
    ]);

    $response->assertOk();
    expect($response->json('dates.submit_request'))->toBeNull()
        ->and($response->json('step_status.submit_request'))->toBe('done');
});

it('rejects unknown steps, statuses and dates', function (array $body, string $field, string $message): void {
    $user = User::factory()->create();
    $pack = PackFixtures::pack($user, PackFixtures::eligibleAssessment());
    $before = $pack->refresh()->only(['step_status', 'dates']);

    $response = $this->actingAs($user)->patchJson(route('api.packs.update', $pack->id), $body);

    $response->assertUnprocessable();
    expect($response->json('errors')[$field][0] ?? null)->toBe($message)
        ->and($pack->refresh()->only(['step_status', 'dates']))->toBe($before);
})->with([
    'unknown step' => [['step_status' => ['bribe' => 'done']], 'step_status', 'Nepoznat korak paketa.'],
    'unknown status' => [['step_status' => ['submit_request' => 'maybe']], 'step_status.submit_request', 'Stanje koraka može biti samo todo ili done.'],
    'wrong date' => [['dates' => ['submit_request' => '4.12.2026.']], 'dates.submit_request', 'Datum mora biti u obliku GGGG-MM-DD.'],
]);

it('hides packs of other users', function (): void {
    $user = User::factory()->create();
    $foreign = PackFixtures::pack(User::factory()->create(), PackFixtures::eligibleAssessment());
    $body = ['step_status' => ['submit_request' => 'done']];

    $this->actingAs($user)->patchJson(route('api.packs.update', $foreign->id), $body)->assertNotFound();

    foreach (['abc', '-1', '99999999999999999999'] as $id) {
        $this->actingAs($user)->patchJson("/api/packs/{$id}", $body)->assertNotFound();
    }
});

it('ignores personal fields on update', function (): void {
    $user = User::factory()->create();
    $pack = PackFixtures::pack($user, PackFixtures::eligibleAssessment());

    $this->actingAs($user)->patchJson(route('api.packs.update', $pack->id), [
        'step_status' => ['submit_request' => 'done'],
        'jmb' => '0101990210005',
        'phone' => '067123456',
    ])->assertOk();

    $row = json_encode($pack->refresh()->getAttributes());
    expect($row)->not->toContain('0101990210005')
        ->and($row)->not->toContain('067123456');
});

it('requires login to update', function (): void {
    $pack = PackFixtures::pack(User::factory()->create(), PackFixtures::eligibleAssessment());

    $this->patchJson(route('api.packs.update', $pack->id), ['step_status' => ['submit_request' => 'done']])
        ->assertUnauthorized();
});
