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
        'monthly_fee', 'fee_months', 'fee_due_day', 'instructor', 'popular', 'status', 'sort_order',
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
            'monthly_fee' => 'integer',
            'fee_months' => 'integer',
            'fee_due_day' => 'integer',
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

    /** True once the admin has set a monthly fee for this program. */
    public function hasFeePlan(): bool
    {
        return $this->monthly_fee !== null;
    }

    /**
     * The program a student's course name refers to. Exact name first (case ignored), then the
     * program sharing the most words with it, so "Makeup Artistry" finds "Professional Makeup
     * Artistry" and "Nail Care Technology" finds "Nail Technology & Nail Art".
     */
    public static function matchCourse(?string $course): ?self
    {
        $course = trim((string) $course);
        if ($course === '') {
            return null;
        }
        $programs = static::all();
        $exact = $programs->first(fn (self $p) => mb_strtolower($p->name) === mb_strtolower($course) || $p->id === $course);
        if ($exact) {
            return $exact;
        }

        $words = fn (string $s) => collect(preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($s)))
            ->filter(fn ($w) => mb_strlen($w) > 3)->unique()->values();
        $want = $words($course);

        return $programs
            ->map(fn (self $p) => [$p, $words($p->name)->intersect($want)->count()])
            ->filter(fn ($pair) => $pair[1] > 0)
            ->sortByDesc(fn ($pair) => $pair[1])
            ->first()[0] ?? null;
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
