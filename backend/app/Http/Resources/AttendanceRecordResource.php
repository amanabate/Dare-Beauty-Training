<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttendanceRecordResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'studentId' => $this->student_id,
            'instructorId' => $this->instructor_id,
            'sessionId' => $this->session_id === '' ? null : $this->session_id,
            'date' => substr((string) $this->date, 0, 10),
            'status' => $this->status,
            // 'manual' (marked by staff) or 'qr' (student scanned the institute QR code).
            'method' => $this->method ?? 'manual',
            'checkedInAt' => $this->checked_in_at?->toIso8601String(),
        ];
    }
}
