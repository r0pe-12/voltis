<?php

use App\Models\Assessment;
use App\Models\User;

it('creates a pack record in the shape of pack-record.json', function (): void {
    $assessment = Assessment::factory()->showcase()->create();

    $response = $this->actingAs(User::factory()->create())
        ->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expectMatchesContract($response, 'pack-record.json');
})->skip('tok: cedis-pack');

it('lists pack records in the shape of packs.json', function (): void {
    $assessment = Assessment::factory()->showcase()->create();
    $this->actingAs(User::factory()->create())
        ->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id])
        ->assertCreated();

    $response = $this->getJson(route('api.packs.index'));

    $response->assertOk();
    expectMatchesContract($response, 'packs.json');
})->skip('tok: cedis-pack');

it('updates a pack record in the shape of pack-record.json', function (): void {
    $assessment = Assessment::factory()->showcase()->create();
    $packId = $this->actingAs(User::factory()->create())
        ->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id])
        ->assertCreated()
        ->json('id');

    $response = $this->patchJson(route('api.packs.update', $packId), [
        'step_status' => ['submit_request' => 'done'],
        'dates' => ['submit_request' => '2026-12-04'],
    ]);

    $response->assertOk();
    expectMatchesContract($response, 'pack-record.json');
})->skip('tok: cedis-pack');
