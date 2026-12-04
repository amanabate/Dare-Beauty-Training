<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Matches the frontend's UserAccount type. */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'fullName' => $this->full_name,
            'email' => $this->email,
            'role' => $this->role,
            'phone' => $this->whenNotNull($this->phone),
            'programEnrolled' => $this->whenNotNull($this->program_enrolled),
            'joinedDate' => $this->joined_date?->toDateString(),
        ];
    }
}
