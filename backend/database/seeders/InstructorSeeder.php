<?php

namespace Database\Seeders;

use App\Models\Instructor;
use Illuminate\Database\Seeder;

/** Instructor roster previously hardcoded in the admin dashboard (INITIAL_INSTRUCTORS). */
class InstructorSeeder extends Seeder
{
    public function run(): void
    {
        $instructors = [
            ['id' => 'INS-101', 'user_id' => 'usr-002', 'name' => 'Selamawit Abera', 'course' => 'Hair Dressing & Styling', 'subjects' => ['Hair Dressing & Styling'], 'phone' => '+251 91 777 8899', 'experience' => '8 Years', 'rating' => 4.9, 'status' => 'Active'],
            ['id' => 'INS-102', 'user_id' => null, 'name' => 'Tigist Haile', 'course' => "Barbering & Men's Grooming", 'subjects' => ["Barbering & Men's Grooming"], 'phone' => '+251 92 888 9900', 'experience' => '6 Years', 'rating' => 4.8, 'status' => 'Active'],
            ['id' => 'INS-103', 'user_id' => null, 'name' => 'Marta Assefa', 'course' => 'Professional Makeup Artistry', 'subjects' => ['Professional Makeup Artistry', 'Beauty Therapy & Skincare'], 'phone' => '+251 93 999 0011', 'experience' => '10 Years', 'rating' => 5.0, 'status' => 'Active'],
            ['id' => 'INS-104', 'user_id' => null, 'name' => 'Frehiwot Zewde', 'course' => 'Nail Technology & Nail Art', 'subjects' => ['Nail Technology & Nail Art', 'Eyelash Extension & Lash Lift'], 'phone' => '+251 94 000 1122', 'experience' => '5 Years', 'rating' => 4.7, 'status' => 'Active'],
        ];

        foreach ($instructors as $instructor) {
            Instructor::updateOrCreate(['id' => $instructor['id']], $instructor);
        }
    }
}
