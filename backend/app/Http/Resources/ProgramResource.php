<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Same shape as the frontend's TrainingProgram type, plus the admin-only fields. */
class ProgramResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'amharicName' => $this->amharic_name ?? '',
            'oromoName' => $this->oromo_name,
            'category' => $this->category,
            'duration' => $this->duration,
            'durationOptions' => $this->duration_options ?? [],
            'description' => $this->description,
            'amharicDescription' => $this->amharic_description ?? '',
            'oromoDescription' => $this->oromo_description,
            'image' => $this->image ?? '',
            'skills' => $this->skills ?? [],
            'amharicSkills' => $this->amharic_skills ?? [],
            'oromoSkills' => $this->oromo_skills ?? [],
            'trainingUnits' => $this->training_units ?? [],
            'certification' => $this->certification ?? '',
            'popular' => $this->popular,
            'fee' => $this->fee,
            'instructor' => $this->instructor,
            'status' => $this->status,
            'sortOrder' => $this->sort_order,
        ];
    }
}
