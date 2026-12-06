<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StudentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'userId' => $this->user_id,
            'instructorId' => $this->instructor_id,
            'name' => $this->name,
            'gender' => $this->gender,
            'course' => $this->course,
            'duration' => $this->duration,
            'status' => $this->status,
            'phone' => $this->phone,
            'email' => $this->email,
            'attendance' => $this->attendance,
            'feeStatus' => $this->fee_status,
            'balance' => (float) $this->balance,
            'competency' => $this->competency,
            'regDate' => $this->reg_date?->toDateString(),
            'hasPhoto' => (bool) $this->photo_path,
            'instructor' => new InstructorResource($this->whenLoaded('instructor')),
        ];
    }
}
