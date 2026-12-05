<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** Where applicants pay the registration fee (a bank account or a mobile-money number). */
class PaymentAccount extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id', 'name', 'short_name', 'type', 'color', 'logo', 'account_name', 'account_number',
        'status', 'sort_order',
    ];

    protected function casts(): array
    {
        return ['sort_order' => 'integer'];
    }

    /** Accounts offered on the application form. */
    public function scopeVisible(Builder $query): void
    {
        $query->where('status', 'Active');
    }

    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('sort_order')->orderBy('name');
    }

    /** A unique slug id from the name ("Wegagen Bank" → wegagen-bank, wegagen-bank-2, ...). */
    public static function uniqueIdFor(string $name): string
    {
        $base = Str::limit(Str::slug($name) ?: 'account', 70, '');
        $id = $base;
        for ($n = 2; static::whereKey($id)->exists(); $n++) {
            $id = "{$base}-{$n}";
        }

        return $id;
    }
}
