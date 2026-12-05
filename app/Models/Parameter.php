<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\ParameterFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A sourced tariff, price, factor or loss, valid from a date; read values through
 * App\Support\Parameters.
 *
 * The primary key is composite (KEY_COLUMNS) and there is no auto-incrementing `id`
 * column. The model keeps Eloquent's default key name `id`, so find(), whereKey(),
 * destroy(), chunk() without an order, chunkById()/lazyById() and Eloquent Collection
 * fresh()/toQuery() fail with an SQL error instead of matching every row of a key.
 * getKey() is always null and identifies no row: do not use is() or Eloquent
 * Collection unique()/find()/contains()/modelKeys() on this model. Read and write
 * rows with where() and upsert() on every column of KEY_COLUMNS; save() and
 * delete() of one loaded row are constrained by the whole key.
 *
 * @property string $key
 * @property CarbonImmutable $valid_from
 * @property string|null $value decimal(14,6), as returned by the database
 * @property string|null $unit
 * @property CarbonImmutable|null $valid_to
 * @property string $source_label
 * @property string|null $source_url
 * @property CarbonImmutable|null $source_date
 * @property bool $needs_source
 * @property string|null $note
 */
class Parameter extends Model
{
    /** @use HasFactory<ParameterFactory> */
    use HasFactory;

    /**
     * Columns of the composite primary key.
     *
     * @var list<string>
     */
    public const array KEY_COLUMNS = ['key', 'valid_from'];

    public $incrementing = false;

    public $timestamps = false;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'key', 'valid_from', 'value', 'unit', 'valid_to', 'source_label', 'source_url', 'source_date', 'needs_source', 'note',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'valid_from' => 'immutable_date',
            'valid_to' => 'immutable_date',
            'source_date' => 'immutable_date',
            'needs_source' => 'boolean',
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
