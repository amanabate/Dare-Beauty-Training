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
        'id', 'user_id', 'instructor_id', 'name', 'gender', 'course', 'duration', 'status',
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
