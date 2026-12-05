<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\StreetFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A named street, keyed by its source (eMapa) id. The `geom` multilinestring
 * (4326) is written through App\Support\Geo and is never mass assigned.
 *
 * @property int $id
 * @property string $name
 * @property string $source
 * @property CarbonImmutable $fetched_at
 */
class Street extends Model
{
    /** @use HasFactory<StreetFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    /**
     * @var list<string>
     */
    protected $fillable = ['id', 'name', 'source', 'fetched_at'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'fetched_at' => 'immutable_datetime',
        ];
    }
}
