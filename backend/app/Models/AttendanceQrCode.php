<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/**
 * The institute's ONE attendance QR code. Only one is ever active; regenerating replaces it and
 * the old one stops working at once. The token itself is kept encrypted (so the admin can show
 * the code again) and looked up by its sha256 hash.
 */
class AttendanceQrCode extends Model
{
    public const ACTIVE = 'active';

    public const DEACTIVATED = 'deactivated';

    public const REPLACED = 'replaced';

    /** Marks the payload as ours; the random part is what makes it secret. */
    public const PREFIX = 'DBI-ATT1.';

    protected $fillable = ['token_hash', 'token', 'status', 'active_slot', 'created_by', 'deactivated_by', 'deactivated_at'];

    protected $hidden = ['token', 'token_hash'];

    protected function casts(): array
    {
        return [
            'token' => 'encrypted',
            'deactivated_at' => 'datetime',
        ];
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function active(): ?self
    {
        return static::where('status', self::ACTIVE)->first();
    }

    /** Retires the current code (if any) and makes a new one, in one step. */
    public static function generate(?string $userId): self
    {
        return DB::transaction(function () use ($userId) {
            static::where('status', self::ACTIVE)->lockForUpdate()->get()->each(fn (self $old) => $old->update([
                'status' => self::REPLACED,
                'active_slot' => null,
                'deactivated_by' => $userId,
                'deactivated_at' => now(),
            ]));

            $token = self::PREFIX.rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');

            return static::create([
                'token_hash' => self::hashToken($token),
                'token' => $token,
                'status' => self::ACTIVE,
                'active_slot' => 1,
                'created_by' => $userId,
            ]);
        });
    }

    /**
     * The code a scan refers to. Accepts the raw token or the link printed in the QR code
     * (…/attend?code=TOKEN). Returns null for anything that is not one of our codes.
     */
    public static function findByScan(string $scanned): ?self
    {
        $scanned = trim($scanned);
        if (str_contains($scanned, '?') && preg_match('/[?&]code=([^&#\s]+)/', $scanned, $m)) {
            $scanned = rawurldecode($m[1]);
        }
        if (! str_starts_with($scanned, self::PREFIX) || strlen($scanned) > 120) {
            return null;
        }

        return static::where('token_hash', self::hashToken($scanned))->first();
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function checkIns(): HasMany
    {
        return $this->hasMany(AttendanceCheckIn::class, 'qr_code_id');
    }
}
