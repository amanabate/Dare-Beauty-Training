<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * The starting accounts (admin, instructor, student). Passwords are never stored in code: they
 * come from SEED_*_PASSWORD in .env (config/seed.php). If one is not set, a new account gets a
 * random password that is printed once, and an existing account keeps its current password.
 */
class UserSeeder extends Seeder
{
    public function run(): void
    {
        $users = [
            'admin' => ['id' => 'usr-001', 'email' => 'admin@darebeauty.edu.et', 'phone' => '+251 911 223 344', 'role' => 'Admin', 'full_name' => 'Dare Admin', 'joined_date' => '2025-01-01'],
            'instructor' => ['id' => 'usr-002', 'email' => 'selamawit@darebeauty.edu.et', 'phone' => '+251 922 334 455', 'role' => 'Instructor', 'full_name' => 'Selamawit Abera', 'joined_date' => '2025-01-10'],
            'student' => ['id' => 'usr-003', 'email' => 'bethlehem.worku@gmail.com', 'phone' => '+251 933 445 566', 'role' => 'Student', 'full_name' => 'Bethlehem Worku', 'joined_date' => '2026-01-10', 'program_enrolled' => 'Hair Dressing & Styling'],
        ];

        foreach ($users as $key => $user) {
            $password = config("seed.passwords.{$key}");
            $exists = User::whereKey($user['id'])->exists();

            if (filled($password)) {
                $user['password'] = $password;
            } elseif (! $exists) {
                $user['password'] = Str::password(16, symbols: false);
                $this->command?->warn("{$user['role']} account {$user['email']}: password {$user['password']}  (shown once; set SEED_".strtoupper($key).'_PASSWORD in .env to choose it)');
            }

            User::updateOrCreate(['id' => $user['id']], $user);
        }
    }
}
