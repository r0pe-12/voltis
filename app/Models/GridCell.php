<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\GridCellFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A weather grid cell, keyed by its centre ("%.4f_%.4f", see App\Support\GridCell).
 *
 * @property string $cell
 * @property float $lat
 * @property float $lng
 * @property float|null $optimal_specific_yield
 * @property CarbonImmutable|null $fetched_at
 */
class GridCell extends Model
{
    /** @use HasFactory<GridCellFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    protected $primaryKey = 'cell';

    protected $keyType = 'string';

    /**
     * @var list<string>
     */
    protected $fillable = ['cell', 'lat', 'lng', 'optimal_specific_yield', 'fetched_at'];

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
