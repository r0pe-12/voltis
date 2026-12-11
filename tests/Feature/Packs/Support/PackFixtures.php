<?php

namespace Tests\Feature\Packs\Support;

use App\Models\Assessment;
use App\Models\DocumentPack;
use App\Models\Roof;
use App\Models\User;
use App\Services\Packs\PackStep;

/**
 * Test helpers of the cedis-pack stream: the showcase assessment (with
 * `rules_fired` of the pvgis-assess plan) and pack records.
 */
final class PackFixtures
{
    /**
     * A new showcase assessment; keys of `$rulesFired` replace those of its
     * `rules_fired`. Every call after the first reuses the one showcase roof.
     *
     * @param  array<string, mixed>  $rulesFired
     */
    public static function eligibleAssessment(array $rulesFired = []): Assessment
    {
        $showcaseRoof = Roof::query()->where('is_showcase', true)->first();
        $assessment = Assessment::factory()->showcase()->create(
            $showcaseRoof === null ? [] : ['roof_id' => $showcaseRoof->id],
        );

        if ($rulesFired !== []) {
            $assessment->forceFill(['rules_fired' => array_replace($assessment->rules_fired, $rulesFired)])->save();
        }

        return $assessment;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public static function pack(User $user, Assessment $assessment, array $attributes = []): DocumentPack
    {
        $pack = new DocumentPack;
        $pack->forceFill([
            'user_id' => $user->id,
            'assessment_id' => $assessment->id,
            'step_status' => PackStep::initialStatus(),
            'dates' => PackStep::initialDates(),
            ...$attributes,
        ])->save();

        return $pack;
    }
}
