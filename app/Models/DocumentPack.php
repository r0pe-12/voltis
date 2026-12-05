<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\DocumentPackFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Progress of a user through the CEDIS connection procedure for one assessment.
 * Both JSON columns always hold all seven steps.
 *
 * @property int $id
 * @property string $assessment_id
 * @property int $user_id
 * @property array<string, 'todo'|'done'> $step_status
 * @property array<string, string|null> $dates
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class DocumentPack extends Model
{
    /** @use HasFactory<DocumentPackFactory> */
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = ['assessment_id', 'user_id', 'step_status', 'dates'];

    /**
     * @return BelongsTo<Assessment, $this>
     */
    public function assessment(): BelongsTo
    {
        return $this->belongsTo(Assessment::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'step_status' => 'array',
            'dates' => 'array',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
