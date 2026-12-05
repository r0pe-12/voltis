<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\BuildingFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * An Overture building, keyed by its GERS id. The `geom` multipolygon (4326) is
 * written through App\Support\Geo and is never mass assigned.
 *
 * @property string $id
 * @property string|null $class
 * @property float|null $height
 * @property int|null $num_floors
 * @property string|null $roof_shape
 * @property float|null $roof_direction
 * @property string|null $source
 * @property CarbonImmutable $imported_at
 */
class Building extends Model
{
    /** @use HasFactory<BuildingFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    protected $keyType = 'string';

    /**
     * @var list<string>
     */
    protected $fillable = ['id', 'class', 'height', 'num_floors', 'roof_shape', 'roof_direction', 'source', 'imported_at'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'imported_at' => 'immutable_datetime',
        ];
    }
}
