<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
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
    protected static function booted(): void
    {
        // A renamed program is renamed everywhere it is written out: students' course,
        // instructors' course and subjects, and student accounts' enrolled program.
        static::updated(function (Program $program) {
            if (! $program->wasChanged('name')) {
                return;
            }
            $old = (string) $program->getOriginal('name');
            $new = $program->name;

            Student::where('program_id', $program->id)->where('course', '!=', $new)->update(['course' => $new]);
            User::where('program_enrolled', $old)->update(['program_enrolled' => $new]);
            Instructor::query()->get()->each(function (Instructor $i) use ($old, $new) {
                $subjects = $i->subjects ?? [];
                $changed = $i->course === $old || in_array($old, $subjects, true);
                if ($changed) {
                    $i->course = $i->course === $old ? $new : $i->course;
                    $i->subjects = array_values(array_unique(array_map(fn ($s) => $s === $old ? $new : $s, $subjects)));
                    $i->saveQuietly();
                }
            });
        });
    }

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

    /** Custom payments the admin added (registration fee, kit, exam…), in the admin's order. */
    public function customFees(): HasMany
    {
        return $this->hasMany(ProgramFee::class)->orderBy('sort_order')->orderBy('id');
    }

    /** True if students of this program have anything to pay: a monthly plan or custom payments. */
    public function hasAnyFees(): bool
    {
        return $this->hasFeePlan() || $this->customFees->isNotEmpty();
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

    /**
     * The program's exact name for a course name typed or stored anywhere ("Makeup Artistry" →
     * "Professional Makeup Artistry"), so every page shows a program under one name. A name that
     * matches no program is returned trimmed, as it was.
     */
    public static function canonicalName(?string $course): ?string
    {
        if ($course === null) {
            return null;
        }

        return static::matchCourse($course)?->name ?? trim($course);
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
