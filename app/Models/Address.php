<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\AddressFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A geocoded address for local-first search. The `point` column (4326) is written
 * through App\Support\Geo::point() and is never mass assigned.
 *
 * @property int $id
 * @property string $label
 * @property string $settlement
 * @property string $street
 * @property string|null $house_no
 * @property string $lat
 * @property string $lng
 * @property string $source
 * @property CarbonImmutable $fetched_at
 */
class Address extends Model
{
    /** @use HasFactory<AddressFactory> */
    use HasFactory;

    public $timestamps = false;

    /**
     * @var list<string>
     */
    protected $fillable = ['label', 'settlement', 'street', 'house_no', 'lat', 'lng', 'source', 'fetched_at'];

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
