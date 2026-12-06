<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Str;

class User extends Authenticatable
{
    use HasFactory;

    public const ROLE_ADMIN = 'Admin';

    public const ROLE_INSTRUCTOR = 'Instructor';

    public const ROLE_STUDENT = 'Student';

    public const ROLE_APPLICANT = 'Applicant';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'full_name',
        'email',
        'password',
        'role',
        'phone',
        'program_enrolled',
        'joined_date',
    ];

    protected $hidden = ['password', 'phone_key'];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'joined_date' => 'date:Y-m-d',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (User $user) {
            $user->id ??= 'usr-'.Str::lower((string) Str::ulid());
            $user->joined_date ??= now()->toDateString();
        });

        // Keep the sign-in lookup key in step with the phone number.
        static::saving(function (User $user) {
            if ($user->isDirty('phone') || ! $user->exists) {
                $user->phone_key = self::phoneKey($user->phone);
            }
        });
    }

    /**
     * A phone number in one comparable form: digits only, without the Ethiopian country
     * code (251) or the trunk 0. "0911 22 33 44", "+251-911-223-344" and "911223344" all
     * give "911223344". Null when there are too few digits to be a phone number.
     */
    public static function phoneKey(?string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone);
        if (str_starts_with($digits, '251') && strlen($digits) >= 12) {
            $digits = substr($digits, 3);
        }
        $digits = ltrim($digits, '0');

        return strlen($digits) >= 7 ? $digits : null;
    }

    /**
     * True for an Ethiopian mobile number: 09XXXXXXXX or 07XXXXXXXX, or the same after +251
     * (+2519XXXXXXXX). Spaces, dashes and brackets are ignored.
     */
    public static function isEthiopianPhone(?string $phone): bool
    {
        return preg_match('/^(?:\+251|0)[79]\d{8}$/', preg_replace('/[\s\-()]+/', '', (string) $phone)) === 1;
    }

    /** True when the sign-in text looks like a phone number rather than an email. */
    public static function looksLikePhone(string $login): bool
    {
        return ! str_contains($login, '@') && preg_match('/^[\d\s()+\-.]+$/', $login) === 1;
    }

    public function student(): HasOne
    {
        return $this->hasOne(Student::class);
    }

    public function invites(): HasMany
    {
        return $this->hasMany(AccountInvite::class);
    }

    public function instructor(): HasOne
    {
        return $this->hasOne(Instructor::class);
    }

    public function hasRole(string ...$roles): bool
    {
        return in_array($this->role, $roles, true);
    }
}
