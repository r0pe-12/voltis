<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\AssessmentFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One PVGIS-based assessment of a roof. The shapes of `roof_geometry`,
 * `rules_fired` and `economics` are the contract of the pvgis-assess plan
 * ("Ugovor: primjer assess.json i oblici JSON kolona"); `inputs` is exactly an
 * AssessRequest body. `economics` is null outside Montenegro.
 *
 * @property string $id
 * @property int|null $roof_id
 * @property float $lat
 * @property float $lng
 * @property float $tilt_deg
 * @property float $aspect_deg
 * @property float $kwp
 * @property float $kwh_year
 * @property list<int|float> $kwh_month
 * @property float $specific_yield
 * @property string $horizon_hash
 * @property array<string, mixed> $inputs
 * @property array<string, mixed> $roof_geometry
 * @property array{terrain: list<float>, buildings: list<float>|null, combined: list<float>} $horizon
 * @property bool $in_montenegro
 * @property array<string, mixed> $rules_fired
 * @property array<string, mixed>|null $economics
 * @property string $source_version
 * @property CarbonImmutable $fetched_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class Assessment extends Model
{
    /** @use HasFactory<AssessmentFactory> */
    use HasFactory, HasUuids;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'roof_id', 'lat', 'lng', 'tilt_deg', 'aspect_deg', 'kwp', 'kwh_year', 'kwh_month', 'specific_yield',
        'horizon_hash', 'inputs', 'roof_geometry', 'horizon', 'in_montenegro', 'rules_fired', 'economics',
        'source_version', 'fetched_at',
    ];

    /**
     * @return BelongsTo<Roof, $this>
     */
    public function roof(): BelongsTo
    {
        return $this->belongsTo(Roof::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'kwh_month' => 'array',
            'inputs' => 'array',
            'roof_geometry' => 'array',
            'horizon' => 'array',
            'in_montenegro' => 'boolean',
            'rules_fired' => 'array',
            'economics' => 'array',
            'fetched_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
