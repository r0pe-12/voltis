<?php

use App\Models\User;
use Carbon\CarbonImmutable;
use Tests\Feature\Packs\Support\PackFixtures;

it('lists only my packs, newest first', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'));
    $user = User::factory()->create();
    $older = PackFixtures::pack($user, PackFixtures::eligibleAssessment());
    PackFixtures::pack(User::factory()->create(), PackFixtures::eligibleAssessment());
    $this->travel(1)->hours();
    $newer = PackFixtures::pack($user, PackFixtures::eligibleAssessment());

    $response = $this->actingAs($user)->getJson(route('api.packs.index'));

    $response->assertOk();
    expectMatchesContract($response, 'packs.json');
    expect($response->json('packs'))->toHaveCount(2)
        ->and($response->json('packs.0.id'))->toBe($newer->id)
        ->and($response->json('packs.1.id'))->toBe($older->id);
});

it('requires login to list', function (): void {
    $this->getJson(route('api.packs.index'))->assertUnauthorized();
});
