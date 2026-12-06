<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Student extends Model
{
    use HasFactory, HasPrefixedSequentialId;

    protected $fillable = [
        'id', 'user_id', 'instructor_id', 'program_id', 'name', 'gender', 'course', 'duration', 'status',
        'phone', 'email', 'attendance', 'fee_status', 'balance', 'competency', 'reg_date',
    ];

    protected function casts(): array
    {
        return [
            'attendance' => 'integer',
            'balance' => 'decimal:2',
            'reg_date' => 'date:Y-m-d',
        ];
    }

    protected function idPrefix(): string
    {
        return 'REG-'.now()->year.'-';
    }

    protected static function booted(): void
    {
        // Keep the program link and the course name in step: the course is always written with
        // the program's exact name, so a student shows under the same program on every page.
        static::saving(function (Student $student) {
            if ($student->isDirty('program_id') && $student->program_id) {
                $student->course = Program::find($student->program_id)?->name ?? $student->course;
            } elseif ($student->isDirty('course')) {
                $program = Program::matchCourse($student->course);
                $student->program_id = $program?->id;
                $student->course = $program?->name ?? trim((string) $student->course);
            }
        });
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class);
    }

    public function feePayments(): HasMany
    {
        return $this->hasMany(FeePayment::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function instructor(): BelongsTo
    {
        return $this->belongsTo(Instructor::class);
    }

    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceRecord::class);
    }
}
