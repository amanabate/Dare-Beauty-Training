<?php

namespace Database\Factories;

use App\Models\Instructor;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Instructor>
 */
class InstructorFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'course' => 'Hair Dressing & Styling',
            'subjects' => ['Hair Dressing & Styling'],
            'phone' => fake()->phoneNumber(),
            'experience' => fake()->numberBetween(1, 15).' Years',
            'rating' => 4.5,
            'status' => 'Active',
        ];
    }
}
