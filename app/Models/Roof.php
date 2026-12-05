<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\RoofFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A saved roof that Voltis monitors. The `geom` polygon (4326) is written through
 * App\Support\Geo and is never mass assigned.
 *
 * @property int $id
 * @property int $user_id
 * @property string|null $building_id
 * @property int|null $emapa_building_id
 * @property float $area_m2
 * @property 'flat'|'mono'|'gable' $roof_type
 * @property float $tilt_deg
 * @property float $aspect_deg
 * @property float|null $usable_factor
 * @property float $kwp
 * @property float $connection_kw
 * @property int $phases
 * @property 'house'|'apartment_building'|'other' $building_type
 * @property bool $has_discount
 * @property list<float>|null $horizon_json combined horizon: 36 elevations from north, clockwise, every 10°
 * @property string $grid_cell
 * @property string|null $label
 * @property bool $is_showcase
 * @property CarbonImmutable|null $forecast_fetched_at
 * @property CarbonImmutable|null $satellite_fetched_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class Roof extends Model
{
    /** @use HasFactory<RoofFactory> */
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'user_id', 'building_id', 'emapa_building_id', 'area_m2', 'roof_type', 'tilt_deg', 'aspect_deg',
        'usable_factor', 'kwp', 'connection_kw', 'phases', 'building_type', 'has_discount', 'horizon_json',
        'grid_cell', 'label', 'is_showcase', 'forecast_fetched_at', 'satellite_fetched_at',
    ];

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<Building, $this>
     */
    public function building(): BelongsTo
    {
        return $this->belongsTo(Building::class);
    }

    /**
     * @return HasMany<HourlySeries, $this>
     */
    public function hourlySeries(): HasMany
    {
        return $this->hasMany(HourlySeries::class);
    }

    /**
     * @return HasMany<ActualProduction, $this>
     */
    public function actualProduction(): HasMany
    {
        return $this->hasMany(ActualProduction::class);
    }

    /**
     * @return HasMany<Assessment, $this>
     */
    public function assessments(): HasMany
    {
        return $this->hasMany(Assessment::class);
    }

    /**
     * @return HasOne<Calibration, $this>
     */
    public function calibration(): HasOne
    {
        return $this->hasOne(Calibration::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'has_discount' => 'boolean',
            'horizon_json' => 'array',
            'is_showcase' => 'boolean',
            'forecast_fetched_at' => 'immutable_datetime',
            'satellite_fetched_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
