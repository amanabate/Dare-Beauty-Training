<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FeePaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'studentId' => $this->student_id,
            'studentName' => $this->student?->name,
            'studentPhone' => $this->student?->phone,
            'programId' => $this->program_id,
            'program' => $this->program?->name ?? $this->student?->course,
            'month' => $this->month,
            'dueDate' => $this->due_date?->toDateString(),
            'amount' => $this->amount,
            'status' => $this->status,
            'hasReceipt' => (bool) $this->receipt_path,
            'paymentMethod' => $this->payment_method,
            'reference' => $this->reference,
            'note' => $this->note,
            'rejectionReason' => $this->rejection_reason,
            'submittedAt' => $this->submitted_at?->toIso8601String(),
            'reviewedAt' => $this->reviewed_at?->toIso8601String(),
        ];
    }
}
