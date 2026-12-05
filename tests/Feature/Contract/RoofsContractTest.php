<?php

use App\Models\Assessment;
use App\Models\Roof;
use App\Models\User;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Queue;

/**
 * The roof answers name the source of every parameter they use, so the tests
 * that compare them with roof.json and roofs.json seed the parameters table.
 * The request body is roof.request.json with the id of the new assessment.
 */
it('saves a roof from an assessment in the shape of roof.json', function (): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);
    $assessment = Assessment::factory()->showcase()->create();

    $response = $this->actingAs(User::factory()->create())->postJson(route('api.roofs.store'), [
        ...File::json(resource_path('js/fixtures/roof.request.json'), JSON_THROW_ON_ERROR),
        'assessment_id' => $assessment->id,
    ]);

    $response->assertCreated();
    expectMatchesContract($response, 'roof.json');
})->skip('tok: auth-roofs');

it('shows my roof with its assessment in the shape of roof.json', function (): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);
    $user = User::factory()->create();
    $roof = Roof::factory()->showcase()->for($user)->create();
    Assessment::factory()->showcase()->create(['roof_id' => $roof->id]);

    $response = $this->actingAs($user)->getJson(route('api.roofs.show', ['roof' => $roof->id]));

    $response->assertOk();
    expectMatchesContract($response, 'roof.json');
})->skip('tok: auth-roofs');

it('deletes my roof with 204 and no body', function (): void {
    Queue::fake();
    $user = User::factory()->create();
    $roof = Roof::factory()->for($user)->create();

    $response = $this->actingAs($user)->deleteJson(route('api.roofs.destroy', ['roof' => $roof->id]));

    $response->assertNoContent();
})->skip('tok: auth-roofs');

it('lists my roofs in the shape of roofs.json', function (): void {
    Queue::fake();
    $this->seed(ParametersSeeder::class);
    $user = User::factory()->create();
    $roof = Roof::factory()->showcase()->for($user)->create();
    Assessment::factory()->showcase()->create(['roof_id' => $roof->id]);

    $response = $this->actingAs($user)->getJson(route('api.roofs.index'));

    $response->assertOk();
    expectMatchesContract($response, 'roofs.json');
})->skip('tok: auth-roofs');

it('deletes my account with 204 and no body', function (): void {
    Queue::fake();
    $user = User::factory()->create();
    Roof::factory()->for($user)->create();

    $response = $this->actingAs($user)->deleteJson(route('api.account.destroy'));

    $response->assertNoContent();
})->skip('tok: auth-roofs');
