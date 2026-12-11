<?php

namespace App\Models;

use App\Contracts\Data\EmapaParcel;
use App\Support\Geo;
use Carbon\CarbonImmutable;
use Database\Factories\ParcelFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A cadastral parcel cached from eMapa, keyed by its eMapa id. The `geom`
 * multipolygon (4326) is written through App\Support\Geo and is never mass assigned.
 *
 * @property int $id
 * @property string $parcel_no
 * @property string $cadastral_municipality
 * @property string $municipality
 * @property CarbonImmutable $fetched_at
 */
class Parcel extends Model
{
    /** @use HasFactory<ParcelFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    /**
     * @var list<string>
     */
    protected $fillable = ['id', 'parcel_no', 'cadastral_municipality', 'municipality', 'fetched_at'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'fetched_at' => 'immutable_datetime',
        ];
    }

    /**
     * Stores (or refreshes) the parcel eMapa gave.
     */
    public static function remember(EmapaParcel $parcel): void
    {
        self::query()->upsert([[
            'id' => $parcel->id,
            'parcel_no' => $parcel->parcelNo,
            'cadastral_municipality' => $parcel->cadastralMunicipality,
            'municipality' => $parcel->municipality,
            'geom' => Geo::multi(Geo::fromGeoJson($parcel->geometry)),
            'fetched_at' => now(),
        ]], ['id'], ['parcel_no', 'cadastral_municipality', 'municipality', 'geom', 'fetched_at']);
    }
}
