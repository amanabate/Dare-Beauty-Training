<?php

namespace App\Models;

use App\Services\AttendanceMatrix;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AttendanceRecord extends Model
{
    use HasFactory;

    protected $fillable = ['student_id', 'instructor_id', 'date', 'session_id', 'status', 'method', 'checked_in_at'];

    protected function casts(): array
    {
        return ['checked_in_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        // The attendance % shown in the Students list follows every check-in and every mark.
        $refresh = fn (AttendanceRecord $r) => AttendanceMatrix::refreshRate($r->student_id);
        static::saved($refresh);
        static::deleted($refresh);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function instructor(): BelongsTo
    {
        return $this->belongsTo(Instructor::class);
    }
}
