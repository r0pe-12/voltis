<?php

use App\Models\Roof;
use App\Models\User;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Gate;

/**
 * A roof is looked up only through its owner, so somebody else's roof and a
 * roof id that is not a positive number of at most 18 digits (bigint range)
 * answer 404, never 403 or 500; every roof route needs a session.
 */
beforeEach(function (): void {
    $this->seed(ParametersSeeder::class);
});

it('hides other users roofs', function (): void {
    $me = User::factory()->create();
    Roof::factory()->for($me)->create();
    $othersRoof = Roof::factory()->create();

    $response = $this->actingAs($me)->getJson("/api/roofs/{$othersRoof->id}");

    $response->assertNotFound();
});

it('answers 404 for malformed roof ids', function (string $id): void {
    $me = User::factory()->create();
    Roof::factory()->for($me)->create();

    $response = $this->actingAs($me)->getJson("/api/roofs/{$id}");

    $response->assertNotFound();
})->with(['abc', '-1', '1e3', '99999999999999999999']);

it('answers 404 for malformed roof ids when deleting', function (string $id): void {
    $me = User::factory()->create();
    Roof::factory()->for($me)->create();

    $response = $this->actingAs($me)->deleteJson("/api/roofs/{$id}");

    $response->assertNotFound();
})->with(['abc', '-1', '1e3', '99999999999999999999']);

it('answers 404 for an unknown roof id of the largest accepted length', function (): void {
    $me = User::factory()->create();

    $response = $this->actingAs($me)->getJson('/api/roofs/999999999999999999');

    $response->assertNotFound();
});

it('requires a session', function (string $method, string $uri): void {
    $response = $this->json($method, $uri);

    $response->assertUnauthorized();
})->with([['GET', '/api/roofs'], ['GET', '/api/roofs/1'], ['DELETE', '/api/roofs/1'], ['DELETE', '/api/account']]);

it('lets only the owner view a roof', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $roof = Roof::factory()->for($owner)->create();
    $showcase = Roof::factory()->showcase()->for($owner)->create();

    expect(Gate::forUser($owner)->allows('view', $roof))->toBeTrue()
        ->and(Gate::forUser($other)->allows('view', $roof))->toBeFalse()
        ->and(Gate::forUser($owner)->inspect('delete', $showcase)->message())->toBe('Krov sa naslovne strane se ne može obrisati.');
});

it('lets only the owner delete a roof that is not on the landing page', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $roof = Roof::factory()->for($owner)->create();

    $othersAttempt = Gate::forUser($other)->inspect('delete', $roof);

    expect(Gate::forUser($owner)->allows('delete', $roof))->toBeTrue()
        ->and($othersAttempt->denied())->toBeTrue()
        ->and($othersAttempt->message())->toBe('Krov sa naslovne strane se ne može obrisati.');
});
