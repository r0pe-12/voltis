<?php

use App\Models\ActualProduction;
use App\Models\Calibration;
use App\Models\HourlySeries;
use App\Models\Roof;
use App\Models\User;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Tests\Feature\Roofs\RoofsFixtures;

/**
 * DELETE /api/roofs/{roof} deletes my roof with its series, production and
 * calibration; its assessments stay as anonymous ones. Someone else's roof is
 * 404 and the roof on the landing page cannot be deleted.
 */
beforeEach(function (): void {
    Queue::fake();
    Mail::fake();
    $this->seed(ParametersSeeder::class);
});

it('deletes a roof with its series and keeps its assessment anonymous', function (): void {
    $user = User::factory()->create();
    $assessment = RoofsFixtures::assessment();
    $roof = RoofsFixtures::roofFromAssessment($user, $assessment);
    HourlySeries::factory()->count(2)->for($roof)->create();
    ActualProduction::factory()->for($roof)->create();
    Calibration::factory()->for($roof)->create();

    $response = $this->actingAs($user)->deleteJson("/api/roofs/{$roof->id}");

    $response->assertNoContent();
    expect(Roof::find($roof->id))->toBeNull()
        ->and(DB::table('hourly_series')->where('roof_id', $roof->id)->count())->toBe(0)
        ->and(DB::table('actual_production')->where('roof_id', $roof->id)->count())->toBe(0)
        ->and(DB::table('calibrations')->where('roof_id', $roof->id)->count())->toBe(0)
        ->and($assessment->fresh())->not->toBeNull()
        ->and($assessment->fresh()->roof_id)->toBeNull();
});

it('does not delete another users roof', function (): void {
    $me = User::factory()->create();
    $othersRoof = Roof::factory()->for(User::factory())->create();

    $response = $this->actingAs($me)->deleteJson("/api/roofs/{$othersRoof->id}");

    $response->assertNotFound();
    expect(Roof::find($othersRoof->id))->not->toBeNull();
});

it('protects the showcase roof', function (): void {
    $user = User::factory()->create();
    $roof = Roof::factory()->showcase()->for($user)->create();

    $response = $this->actingAs($user)->deleteJson("/api/roofs/{$roof->id}");

    $response->assertForbidden();
    expect($response->json('message'))->toBe('Krov sa naslovne strane se ne može obrisati.')
        ->and(Roof::find($roof->id))->not->toBeNull();
});
