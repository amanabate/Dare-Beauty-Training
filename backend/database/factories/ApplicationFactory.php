<?php

namespace Database\Factories;

use App\Models\Application;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Application>
 */
class ApplicationFactory extends Factory
{
    public function definition(): array
    {
        return [
            'full_name' => fake()->name(),
            'email' => fake()->safeEmail(),
            'phone' => fake()->phoneNumber(),
            'program_id' => 'hair-dressing',
            'duration' => '3 Months',
            'gender' => 'female',
            'preferred_shift' => 'morning',
            'education_level' => 'Grade 10 Complete',
            'status' => Application::STATUS_PENDING,
        ];
    }
}
