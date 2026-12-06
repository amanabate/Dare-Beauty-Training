<?php

namespace Database\Seeders;

use App\Models\Student;
use Illuminate\Database\Seeder;

/** Student roster previously hardcoded in the admin dashboard (INITIAL_STUDENTS). */
class StudentSeeder extends Seeder
{
    public function run(): void
    {
        $instructorByCourse = [
            'Hair Dressing & Styling' => 'INS-101',
            "Barbering & Men's Grooming" => 'INS-102',
            'Professional Makeup Artistry' => 'INS-103',
            'Nail Technology & Nail Art' => 'INS-104',
        ];

        $students = [
            ['REG-2026-001', null, 'Abebe Kebede', 'Male', 'Hair Dressing & Styling', '3 Months', 'Active', '+251 91 123 4567', 'abebe@gmail.com', 88, 'Pending', 2500, 'Competent', '2026-05-10'],
            ['REG-2026-002', null, 'Tigist Haile', 'Female', 'Professional Makeup Artistry', '3 Months', 'Active', '+251 92 234 5678', 'tigist@gmail.com', 94, 'Pending', 1800, 'Highly Competent', '2026-05-12'],
            ['REG-2026-003', null, 'Chala Bekele', 'Male', "Barbering & Men's Grooming", '3 Months', 'Active', '+251 93 345 6789', 'chala@gmail.com', 68, 'Pending', 3000, 'Developing Competence', '2026-05-15'],
            ['REG-2026-004', null, 'Selam Alemu', 'Female', 'Nail Technology & Nail Art', '3 Months', 'Active', '+251 94 456 7890', 'selam@gmail.com', 91, 'Pending', 1200, 'Competent', '2026-05-18'],
            ['REG-2026-005', 'usr-003', 'Bethlehem Worku', 'Female', 'Hair Dressing & Styling', '6 Months', 'Graduated', '+251 91 567 8901', 'bethlehem@gmail.com', 98, 'Paid', 0, 'Highly Competent', '2026-01-10'],
            ['REG-2026-006', null, 'Kaleb Desta', 'Male', "Barbering & Men's Grooming", '3 Months', 'Graduated', '+251 92 678 9012', 'kaleb@gmail.com', 96, 'Paid', 0, 'Highly Competent', '2026-02-01'],
            ['REG-2026-007', null, 'Hiwot Tsegaye', 'Female', 'Professional Makeup Artistry', '6 Months', 'Graduated', '+251 93 789 0123', 'hiwot@gmail.com', 95, 'Paid', 0, 'Highly Competent', '2026-01-15'],
            ['REG-2026-008', null, 'Dawit Tadesse', 'Male', "Barbering & Men's Grooming", '3 Months', 'At Risk', '+251 94 890 1234', 'dawit@gmail.com', 64, 'Paid', 0, 'Developing Competence', '2026-05-20'],
        ];

        foreach ($students as [$id, $userId, $name, $gender, $course, $duration, $status, $phone, $email, $attendance, $feeStatus, $balance, $competency, $regDate]) {
            Student::updateOrCreate(['id' => $id], [
                'user_id' => $userId,
                'instructor_id' => $instructorByCourse[$course] ?? null,
                'name' => $name,
                'gender' => $gender,
                'course' => $course,
                'duration' => $duration,
                'status' => $status,
                'phone' => $phone,
                'email' => $email,
                'attendance' => $attendance,
                'fee_status' => $feeStatus,
                'balance' => $balance,
                'competency' => $competency,
                'reg_date' => $regDate,
            ]);
        }
    }
}
