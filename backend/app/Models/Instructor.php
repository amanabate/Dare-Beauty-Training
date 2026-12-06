<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Instructor extends Model
{
    use HasFactory, HasPrefixedSequentialId;

    protected $fillable = [
        'id', 'user_id', 'name', 'course', 'subjects', 'phone', 'experience', 'rating', 'status',
    ];

    protected function casts(): array
    {
        return [
            'subjects' => 'array',
            'rating' => 'float',
        ];
    }

    protected static function booted(): void
    {
        // Course and subjects use the programs' exact names ("Barbering" → "Barbering & Men's Grooming").
        static::saving(function (Instructor $instructor) {
            if ($instructor->isDirty('course')) {
                $instructor->course = Program::canonicalName($instructor->course);
            }
            if ($instructor->isDirty('subjects') && is_array($instructor->subjects)) {
                $instructor->subjects = array_values(array_unique(array_map(
                    fn ($s) => Program::canonicalName((string) $s), $instructor->subjects,
                )));
            }
        });
    }

    protected function idPrefix(): string
    {
        return 'INS-';
    }

    protected function idStart(): int
    {
        return 101;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function students(): HasMany
    {
        return $this->hasMany(Student::class);
    }

    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceRecord::class);
    }
}
