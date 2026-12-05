<?php

namespace App\Models;

use Database\Factories\MontenegroBorderFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * The state border of Montenegro. The `geom` multipolygon (4326) is written
 * through App\Support\Geo and is never mass assigned.
 *
 * @property int $id
 */
class MontenegroBorder extends Model
{
    /** @use HasFactory<MontenegroBorderFactory> */
    use HasFactory;

    public $incrementing = false;

    public $timestamps = false;

    protected $table = 'montenegro_border';

    /**
     * @var list<string>
     */
    protected $fillable = ['id'];
}
