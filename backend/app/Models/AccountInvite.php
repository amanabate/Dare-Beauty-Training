<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/** A one-time "create your password" link (see the account_invites migration). */
class AccountInvite extends Model
{
    /** How long a link works. */
    public const VALID_DAYS = 7;

    protected $fillable = ['user_id', 'token_hash', 'created_by', 'expires_at', 'used_at', 'revoked_at'];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'used_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    /**
     * A new link for this account. Any earlier link that was not used stops working.
     *
     * @return array{0: self, 1: string} The invite and its secret (shown once, never stored).
     */
    public static function issue(User $user, ?User $by = null): array
    {
        static::where('user_id', $user->id)->whereNull('used_at')->whereNull('revoked_at')->update(['revoked_at' => now()]);

        $token = Str::random(48);
        $invite = static::create([
            'user_id' => $user->id,
            'token_hash' => self::hashToken($token),
            'created_by' => $by?->id,
            'expires_at' => now()->addDays(self::VALID_DAYS),
        ]);

        return [$invite, $token];
    }

    public static function findByToken(string $token): ?self
    {
        return strlen($token) > 100 ? null : static::where('token_hash', self::hashToken($token))->first();
    }

    /** Why this link cannot be used (null when it can). */
    public function problem(): ?string
    {
        return match (true) {
            $this->used_at !== null => 'used',
            $this->revoked_at !== null => 'replaced',
            $this->expires_at->isPast() => 'expired',
            default => null,
        };
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
