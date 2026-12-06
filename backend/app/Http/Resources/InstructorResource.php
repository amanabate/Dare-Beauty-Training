<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InstructorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'userId' => $this->user_id,
            'name' => $this->name,
            'course' => $this->course,
            'subjects' => $this->subjects ?? [],
            'phone' => $this->phone,
            'experience' => $this->experience,
            'rating' => $this->rating,
            'activeStudents' => $this->whenCounted('students'),
            'status' => $this->status,
            // Sign-in account: none yet, invited (link sent, no password created yet) or active.
            'account' => ! $this->user_id ? 'none'
                : ($this->relationLoaded('user') && $this->user && $this->user->invites_count > 0 && $this->user->used_invites_count === 0 ? 'invited' : 'active'),
        ];
    }
}
