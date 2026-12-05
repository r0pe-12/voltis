<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\HourlySeriesFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One hour of weather and energy for a roof: forecast (`*_f`, expected) and
 * satellite (`*_s`, measured). Rows are written in bulk with query-builder upserts.
 *
 * The primary key is composite (KEY_COLUMNS) and the table has no `id` column. The
 * model keeps Eloquent's default key name `id`, so find(), whereKey(), destroy(),
 * chunk() without an order, chunkById()/lazyById() and Eloquent Collection
 * fresh()/toQuery() fail with an SQL error instead of matching the wrong rows.
 * getKey() is always null and identifies no row: do not use is() or Eloquent
 * Collection unique()/find()/contains()/modelKeys() on this model. Read and write
 * rows with where() and upsert() on every column of KEY_COLUMNS; save() and
 * delete() of one loaded row are constrained by the whole key.
 *
 * @property int $roof_id
 * @property CarbonImmutable $ts
 * @property float|null $ghi_f
 * @property float|null $dni_f
 * @property float|null $dhi_f
 * @property float|null $ghi_s
 * @property float|null $dni_s
 * @property float|null $dhi_s
 * @property float|null $temp_c
 * @property float|null $wind_ms
 * @property float|null $kwh_expected
 * @property float|null $kwh_measured
 * @property CarbonImmutable|null $updated_at
 */
class HourlySeries extends Model
{
    /** @use HasFactory<HourlySeriesFactory> */
    use HasFactory;

    public const CREATED_AT = null;

    /**
     * Columns of the composite primary key.
     *
     * @var list<string>
     */
    public const array KEY_COLUMNS = ['roof_id', 'ts'];

    public $incrementing = false;

    protected $table = 'hourly_series';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'roof_id', 'ts', 'ghi_f', 'dni_f', 'dhi_f', 'ghi_s', 'dni_s', 'dhi_s', 'temp_c', 'wind_ms',
        'kwh_expected', 'kwh_measured',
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
            'ts' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }

    /**
     * Eloquent tracks a single key column, so a save or delete of one row is
     * constrained by every column of the composite key.
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    protected function setKeysForSaveQuery($query): Builder
    {
        return $this->whereCompositeKey($query);
    }

    /**
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    protected function setKeysForSelectQuery($query): Builder
    {
        return $this->whereCompositeKey($query);
    }

    /**
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    private function whereCompositeKey(Builder $query): Builder
    {
        foreach (self::KEY_COLUMNS as $column) {
            $query->where($column, '=', $this->getRawOriginal($column) ?? $this->getAttributes()[$column] ?? null);
        }

        return $query;
    }
}
