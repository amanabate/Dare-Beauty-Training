<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/** The demo accounts the former Node backend accepted, with the same ids and passwords. */
class UserSeeder extends Seeder
{
    public function run(): void
    {
        $users = [
            ['id' => 'usr-001', 'email' => 'admin@darebeauty.edu.et', 'password' => 'admin123', 'phone' => '+251 911 223 344', 'role' => 'Admin', 'full_name' => 'Dare Admin', 'joined_date' => '2025-01-01'],
            ['id' => 'usr-002', 'email' => 'selamawit@darebeauty.edu.et', 'password' => 'instructor123', 'phone' => '+251 922 334 455', 'role' => 'Instructor', 'full_name' => 'Selamawit Abera', 'joined_date' => '2025-01-10'],
            ['id' => 'usr-003', 'email' => 'bethlehem.worku@gmail.com', 'password' => 'student123', 'phone' => '+251 933 445 566', 'role' => 'Student', 'full_name' => 'Bethlehem Worku', 'joined_date' => '2026-01-10', 'program_enrolled' => 'Hair Dressing & Styling'],
        ];

        foreach ($users as $user) {
            User::updateOrCreate(['id' => $user['id']], $user);
        }
    }
}
