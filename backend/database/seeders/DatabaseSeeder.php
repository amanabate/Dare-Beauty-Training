<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            UserSeeder::class,
            InstructorSeeder::class,
            // Programs first: students link to theirs (Student::program_id).
            ProgramSeeder::class,
            StudentSeeder::class,
            ApplicationSeeder::class,
        ]);
    }
}
