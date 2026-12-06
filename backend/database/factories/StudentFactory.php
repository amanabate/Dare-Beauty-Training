<?php

namespace Database\Factories;

use App\Models\Student;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Student>
 */
class StudentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'gender' => 'Female',
            'course' => 'Professional Makeup Artistry',
            'duration' => '3 Months',
            'status' => 'Active',
            'phone' => fake()->phoneNumber(),
            'email' => fake()->unique()->safeEmail(),
            'attendance' => 90,
            'fee_status' => 'Pending',
            'balance' => 1500,
            'competency' => 'Competent',
            'reg_date' => now()->toDateString(),
        ];
    }
}
