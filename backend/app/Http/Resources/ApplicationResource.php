<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApplicationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'fullName' => $this->full_name,
            'email' => $this->email,
            'phone' => $this->phone,
            'programId' => $this->program_id,
            // Program name for display; falls back to the id if the program was deleted.
            'program' => $this->program?->name ?? $this->program_id,
            'duration' => $this->duration,
            'gender' => $this->gender,
            'preferredShift' => $this->preferred_shift,
            'educationLevel' => $this->education_level,
            'message' => $this->message,
            'receiptPath' => $this->payment_receipt_path,
            'hasReceipt' => (bool) $this->payment_receipt_path,
            'paymentMethod' => $this->payment_method,
            'studentId' => $this->student_id,
            'rejectionReason' => $this->rejection_reason,
            'status' => $this->status,
            'reviewedBy' => $this->reviewed_by,
            'reviewedAt' => $this->reviewed_at?->toIso8601String(),
            'date' => $this->created_at?->toDateString(),
        ];
    }
}
