<?php

use App\Contracts\AssessmentService;
use App\Jobs\RefreshAssessments;
use App\Models\Assessment;
use App\Models\Roof;
use Database\Seeders\MontenegroBorderSeeder;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Sleep;
use Tests\Feature\Assessment\Support\AssessFixtures;
use Tests\Feature\Assessment\Support\PvgisFake;

beforeEach(function () {
    $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]);
    $this->travelTo('2026-12-04 10:45:00');
    Sleep::fake();
    PvgisFake::up();
});

/**
 * An assessment of the drawn showcase roof, saved to the roof.
 */
function assessmentOfRoof(Roof $roof): Assessment
{
    $assessment = app(AssessmentService::class)->assess(AssessFixtures::input());
    $assessment->forceFill(['roof_id' => $roof->id])->save();

    return $assessment;
}

it('refreshes assessments of saved roofs older than 30 days', function () {
    $roof = Roof::factory()->showcase()->create();
    assessmentOfRoof($roof);

    $this->travelTo('2027-01-05 10:45:00');
    (new RefreshAssessments)->handle(app(AssessmentService::class));

    $assessments = Assessment::query()->where('roof_id', $roof->id)->latest()->get();

    expect($assessments)->toHaveCount(2)
        ->and($assessments->first()->fetched_at->toIso8601ZuluString())->toBe('2027-01-05T10:45:00Z')
        ->and(round((float) $assessments->first()->kwp, 1))->toBe(3.9)
        ->and(app(AssessmentService::class)->refreshStale())->toBe(0);
});

it('leaves recent and unsaved assessments alone', function () {
    app(AssessmentService::class)->assess(AssessFixtures::input());

    $this->travelTo('2026-12-10 10:45:00');
    Cache::flush();
    assessmentOfRoof(Roof::factory()->showcase()->create());

    $this->travelTo('2027-01-08 10:45:00');
    $calls = PvgisFake::calls('PVcalc');

    expect(app(AssessmentService::class)->refreshStale())->toBe(0)
        ->and(PvgisFake::calls('PVcalc'))->toBe($calls);
});

it('keeps going when PVGIS is down', function () {
    assessmentOfRoof(Roof::factory()->showcase()->create());
    assessmentOfRoof(Roof::factory()->create());

    $this->travelTo('2027-01-05 10:45:00');
    Cache::flush();
    PvgisFake::down();

    expect(app(AssessmentService::class)->refreshStale())->toBe(0)
        ->and(Assessment::count())->toBe(2);
});
