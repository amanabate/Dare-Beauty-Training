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
        // Keep the program link in step with the course name (the admin types the course).
        static::saving(function (Student $student) {
            if ($student->isDirty('course') && ! $student->isDirty('program_id')) {
                $student->program_id = Program::matchCourse($student->course)?->id;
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
