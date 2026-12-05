<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\CalibrationFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The latest calibration factor of a roof (one row per roof).
 *
 * @property int $roof_id
 * @property float|null $k
 * @property int $window_days
 * @property float|null $deviation_before_pct
 * @property float|null $deviation_after_pct
 * @property CarbonImmutable $computed_at
 */
class Calibration extends Model
{
    /** @use HasFactory<CalibrationFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    protected $primaryKey = 'roof_id';

    /**
     * @var list<string>
     */
    protected $fillable = ['roof_id', 'k', 'window_days', 'deviation_before_pct', 'deviation_after_pct', 'computed_at'];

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
            'computed_at' => 'immutable_datetime',
        ];
    }
}
