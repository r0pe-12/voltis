<?php

use App\Models\Roof;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Monitoring\MonitoringFixtures;
use Tests\Feature\Monitoring\PreviewFixtures;

beforeEach(function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-04T09:45:49Z'));
    $this->seed(ParametersSeeder::class);
    $this->roof = Roof::factory()->showcase()->create();
    MonitoringFixtures::actual($this->roof->id, '2026-11-23', 3.2);
    $this->actingAs($this->roof->user);
});

/**
 * POST /api/roofs/{roof}/production of the showcase roof.
 *
 * @param  array<string, mixed>  $body
 */
function postProduction(array $body): TestResponse
{
    return test()->postJson(route('api.roofs.production', ['roof' => test()->roof->id]), $body);
}

it('previews a csv without writing by default', function (): void {
    $response = postProduction(['csv' => PreviewFixtures::designCsv()])->assertOk();

    expect($response->json('dry_run'))->toBeTrue()
        ->and($response->json('source'))->toBe('csv')
        ->and($response->json('summary'))->toBe(['new' => 11, 'replace' => 1, 'unchanged' => 0, 'error' => 1])
        ->and($response->json('written'))->toBe(0)
        ->and($response->json('rows.6.error'))->toBe('empty_value')
        ->and(DB::table('actual_production')->count())->toBe(1);
    expectMatchesContract($response, 'production-preview.json');
});

it('writes a csv when asked', function (): void {
    $response = postProduction(['csv' => PreviewFixtures::designCsv(), 'dry_run' => false])->assertOk();

    expect($response->json('written'))->toBe(12)
        ->and(DB::table('actual_production')->count())->toBe(12);
});

it('writes one manual day that the daily view then shows', function (): void {
    $response = postProduction(['day' => '2026-12-03', 'kwh' => 10.5, 'dry_run' => false])->assertOk();

    expect($response->json('written'))->toBe(1)
        ->and($response->json('source'))->toBe('manual');

    $daily = $this->getJson(route('api.roofs.daily', ['roof' => $this->roof->id, 'from' => '2026-12-03', 'to' => '2026-12-03']))->assertOk();

    expect($daily->json('days.0.actual_kwh'))->toEqualWithDelta(10.5, 0.001);
});

it('rejects a malformed request', function (array $body, string $field): void {
    postProduction($body)->assertUnprocessable()->assertJsonValidationErrors([$field]);

    expect(DB::table('actual_production')->count())->toBe(1);
})->with([
    [[], 'day'],
    [['csv' => 'x', 'day' => '2026-12-03', 'kwh' => 1], 'csv'],
    [['day' => '03.12.2026', 'kwh' => 1], 'day'],
    [['day' => '2026-12-03'], 'kwh'],
    [['day' => '2026-12-03', 'kwh' => 'deset'], 'kwh'],
    [['csv' => str_repeat('a', 65537)], 'csv'],
    [['csv' => 'x', 'dry_run' => 'možda'], 'dry_run'],
]);

it('answers validation in Montenegrin', function (): void {
    expect(postProduction([])->assertUnprocessable()->json('errors.day.0'))->toContain('datum');
});

it('does not touch another users roof', function (): void {
    $this->actingAs(User::factory()->create());
    postProduction(['day' => '2026-12-03', 'kwh' => 1, 'dry_run' => false])->assertNotFound();

    expect(DB::table('actual_production')->count())->toBe(1);

    auth()->forgetGuards();
    postProduction(['day' => '2026-12-03', 'kwh' => 1, 'dry_run' => false])->assertUnauthorized();
});
