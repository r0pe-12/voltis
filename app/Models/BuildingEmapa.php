<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\BuildingEmapaFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A cadastral building cached from eMapa, keyed by its eMapa object id. The `geom`
 * multipolygon (4326) is written through App\Support\Geo and is never mass assigned.
 *
 * @property int $id
 * @property string $parcel_no
 * @property string $cadastral_municipality
 * @property string $municipality
 * @property float $area_m2
 * @property float|null $height_m
 * @property string|null $roof_code
 * @property CarbonImmutable $fetched_at
 */
class BuildingEmapa extends Model
{
    /** @use HasFactory<BuildingEmapaFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    protected $table = 'buildings_emapa';

    /**
     * @var list<string>
     */
    protected $fillable = ['id', 'parcel_no', 'cadastral_municipality', 'municipality', 'area_m2', 'height_m', 'roof_code', 'fetched_at'];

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
