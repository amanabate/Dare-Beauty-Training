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
