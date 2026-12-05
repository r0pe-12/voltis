<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/**
 * A Voltis account. Sign-in is by magic link only, so there is no password.
 *
 * @property int $id
 * @property string $email
 * @property string|null $name
 * @property string|null $remember_token
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * @var list<string>
     */
    protected $fillable = ['email', 'name'];

    /**
     * @var list<string>
     */
    protected $hidden = ['remember_token'];

    /**
     * @return HasMany<Roof, $this>
     */
    public function roofs(): HasMany
    {
        return $this->hasMany(Roof::class);
    }

    /**
     * @return HasMany<DocumentPack, $this>
     */
    public function documentPacks(): HasMany
    {
        return $this->hasMany(DocumentPack::class);
    }

    /**
     * @return HasMany<MagicLinkToken, $this>
     */
    public function magicLinkTokens(): HasMany
    {
        return $this->hasMany(MagicLinkToken::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
