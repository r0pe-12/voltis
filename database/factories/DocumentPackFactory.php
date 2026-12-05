<?php

namespace Database\Factories;

use App\Models\Assessment;
use App\Models\DocumentPack;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A freshly started CEDIS document pack: all seven steps to do, no dates yet.
 *
 * @extends Factory<DocumentPack>
 */
class DocumentPackFactory extends Factory
{
    /**
     * The seven steps of the CEDIS procedure, in order.
     *
     * @var list<string>
     */
    private const array STEPS = [
        'submit_request', 'technical_conditions', 'building_notice', 'installation',
        'completion_notice', 'cedis_inspection', 'supply_contract',
    ];

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'assessment_id' => Assessment::factory(),
            'user_id' => User::factory(),
            'step_status' => array_fill_keys(self::STEPS, 'todo'),
            'dates' => array_fill_keys(self::STEPS, null),
        ];
    }
}
