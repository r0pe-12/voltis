<?php

use App\Contracts\AssessmentService;
use App\Services\Assessment\AssessInputData;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Sleep;
use Illuminate\Support\Str;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();
    PvgisFake::up();
});

it('shows a stored assessment in the contract shape', function () {
    AssessFixtures::insertShowcaseEmapa();
    $posted = $this->postJson(route('api.assess'), AssessFixtures::contractRequest());
    $posted->assertOk();

    $response = $this->getJson(route('api.assessments.show', $posted->json('id')));

    $response->assertOk();
    expectMatchesContract($response, 'assess.json');

    expect($response->json('stale'))->toBeFalse()
        ->and($response->json('id'))->toBe($posted->json('id'))
        ->and($response->json('inputs'))->toEqual($posted->json('inputs'))
        ->and($response->json('fetched_at'))->toBe($posted->json('fetched_at'))
        ->and($response->json('production.kwh_year.value'))->toBe(4994.0);
});

it('shows the stored inputs of an older assessment', function () {
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());

    $response = $this->getJson(route('api.assessments.show', $assessment->id));

    $response->assertOk();

    expect($response->json('inputs'))->toEqual(AssessInputData::toArray(AssessFixtures::input()));
});

it('returns 404 for unknown and malformed ids', function () {
    $this->getJson(route('api.assessments.show', (string) Str::uuid()))->assertNotFound();
    $this->getJson(route('api.assessments.show', 'not-a-uuid'))->assertNotFound();
});
