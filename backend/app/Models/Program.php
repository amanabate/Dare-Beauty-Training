<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Program extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id', 'name', 'amharic_name', 'oromo_name', 'category', 'duration', 'duration_options',
        'description', 'amharic_description', 'oromo_description', 'image', 'skills',
        'amharic_skills', 'oromo_skills', 'training_units', 'certification', 'fee',
        'instructor', 'popular', 'status', 'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'duration_options' => 'array',
            'skills' => 'array',
            'amharic_skills' => 'array',
            'oromo_skills' => 'array',
            'training_units' => 'array',
            'fee' => 'integer',
            'popular' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    /** Programs visitors can see and apply for. */
    public function scopeVisible(Builder $query): void
    {
        $query->where('status', 'Active');
    }

    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('sort_order')->orderBy('name');
    }

    /** A unique slug id from the program name ("Hair Dressing" → hair-dressing, hair-dressing-2, ...). */
    public static function uniqueIdFor(string $name): string
    {
        $base = Str::slug($name) ?: 'program';
        $base = Str::limit($base, 70, '');
        $id = $base;
        for ($n = 2; static::whereKey($id)->exists(); $n++) {
            $id = "{$base}-{$n}";
        }

        return $id;
    }
}
