<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Audit entry: one QR check-in attempt, accepted or rejected, with what was checked. */
class AttendanceCheckIn extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'user_id', 'student_id', 'qr_code_id', 'attendance_record_id', 'result', 'reason', 'message',
        'latitude', 'longitude', 'accuracy_m', 'distance_m', 'location_at', 'ip', 'user_agent',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'accuracy_m' => 'float',
            'distance_m' => 'float',
            'location_at' => 'datetime',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function qrCode(): BelongsTo
    {
        return $this->belongsTo(AttendanceQrCode::class, 'qr_code_id');
    }

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'studentId' => $this->student_id,
            'studentName' => $this->student?->name,
            'qrCodeId' => $this->qr_code_id,
            'attendanceRecordId' => $this->attendance_record_id,
            'result' => $this->result,
            'reason' => $this->reason,
            'message' => $this->message,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'accuracyM' => $this->accuracy_m !== null ? round($this->accuracy_m, 1) : null,
            'distanceM' => $this->distance_m !== null ? round($this->distance_m, 1) : null,
            'locationAt' => $this->location_at?->toIso8601String(),
            'ip' => $this->ip,
            'at' => $this->created_at?->toIso8601String(),
        ];
    }
}
