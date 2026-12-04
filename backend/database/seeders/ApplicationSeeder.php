<?php

namespace Database\Seeders;

use App\Models\Application;
use Illuminate\Database\Seeder;

/** Applications previously hardcoded in the admin dashboard (INITIAL_APPLICATIONS). */
class ApplicationSeeder extends Seeder
{
    public function run(): void
    {
        $applications = [
            ['APP-8801', 'Hawi Girma', '+251 95 111 2233', 'hawi@gmail.com', 'hair-dressing', '3 Months', 'morning', 'Pending Approval', '2026-08-04'],
            ['APP-8802', 'Birtukan Mamo', '+251 96 222 3344', 'birtukan@gmail.com', 'makeup-artistry', '6 Months', 'afternoon', 'Pending Approval', '2026-08-03'],
            ['APP-8803', 'Sileshi Bekele', '+251 97 333 4455', 'sileshi@gmail.com', 'barbering', '3 Months', 'weekend', 'Approved', '2026-08-01'],
        ];

        foreach ($applications as [$id, $name, $phone, $email, $programId, $duration, $shift, $status, $date]) {
            $application = Application::updateOrCreate(['id' => $id], [
                'full_name' => $name,
                'phone' => $phone,
                'email' => $email,
                'program_id' => $programId,
                'duration' => $duration,
                'preferred_shift' => $shift,
                'status' => $status,
                'reviewed_by' => $status === 'Pending Approval' ? null : 'usr-001',
            ]);
            $application->forceFill(['created_at' => $date.' 09:00:00', 'updated_at' => $date.' 09:00:00'])->saveQuietly();
        }
    }
}
