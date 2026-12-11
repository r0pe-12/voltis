<?php

use App\Models\ActualProduction;
use App\Models\Assessment;
use App\Models\Calibration;
use App\Models\DocumentPack;
use App\Models\HourlySeries;
use App\Models\Roof;
use App\Models\User;
use App\Services\Auth\MagicLinkBroker;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Tests\Feature\Roofs\RoofsFixtures;

/**
 * DELETE /api/account deletes the account with its roofs, series, packs,
 * sign-in tokens and the assessments of its roofs, then signs out. The
 * account that holds the landing page roof cannot be deleted.
 */
beforeEach(function (): void {
    Queue::fake();
    Mail::fake();
    $this->seed(ParametersSeeder::class);
});

it('deletes the account and everything that belongs to it', function (): void {
    $user = User::factory()->create(['email' => 'ime@primjer.me']);
    $assessment = RoofsFixtures::assessment();
    $roof = RoofsFixtures::roofFromAssessment($user, $assessment);
    HourlySeries::factory()->count(2)->for($roof)->create();
    ActualProduction::factory()->for($roof)->create();
    Calibration::factory()->for($roof)->create();
    DocumentPack::factory()->for($user)->for($assessment)->create();
    app(MagicLinkBroker::class)->send('ime@primjer.me', null);
    $other = User::factory()->create();
    $othersRoof = Roof::factory()->for($other)->create();
    $anonymous = RoofsFixtures::assessment();

    $response = $this->actingAs($user)->deleteJson('/api/account');

    $response->assertNoContent();
    $this->assertGuest();
    expect(User::find($user->id))->toBeNull()
        ->and(Roof::where('user_id', $user->id)->count())->toBe(0)
        ->and(DB::table('hourly_series')->where('roof_id', $roof->id)->count())->toBe(0)
        ->and(DB::table('actual_production')->where('roof_id', $roof->id)->count())->toBe(0)
        ->and(DB::table('calibrations')->where('roof_id', $roof->id)->count())->toBe(0)
        ->and(DB::table('document_packs')->where('user_id', $user->id)->count())->toBe(0)
        ->and(DB::table('magic_link_tokens')->where('user_id', $user->id)->count())->toBe(0)
        ->and(Assessment::find($assessment->id))->toBeNull()
        ->and(Roof::find($othersRoof->id))->not->toBeNull()
        ->and(Assessment::find($anonymous->id))->not->toBeNull();
});

it('refuses to delete the account that holds the showcase roof', function (): void {
    $user = User::factory()->create();
    Roof::factory()->showcase()->for($user)->create();

    $response = $this->actingAs($user)->deleteJson('/api/account');

    $response->assertForbidden();
    expect($response->json('message'))->toBe('Nalog koji čuva krov sa naslovne strane se ne može obrisati.')
        ->and(User::find($user->id))->not->toBeNull();
    $this->assertAuthenticatedAs($user);
});
