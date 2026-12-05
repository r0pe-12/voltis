<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\ActualProductionFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Energy a roof actually produced on one local day, as entered by its owner. Rows
 * are written with query-builder upserts.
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
 * @property CarbonImmutable $day
 * @property float $kwh
 * @property 'manual'|'csv'|'inverter' $source
 * @property CarbonImmutable|null $created_at
 */
class ActualProduction extends Model
{
    /** @use HasFactory<ActualProductionFactory> */
    use HasFactory;

    public const UPDATED_AT = null;

    /**
     * Columns of the composite primary key.
     *
     * @var list<string>
     */
    public const array KEY_COLUMNS = ['roof_id', 'day'];

    public $incrementing = false;

    protected $table = 'actual_production';

    /**
     * @var list<string>
     */
    protected $fillable = ['roof_id', 'day', 'kwh', 'source'];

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
            'day' => 'immutable_date',
            'created_at' => 'immutable_datetime',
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
