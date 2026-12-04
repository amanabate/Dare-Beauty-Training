<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AttendanceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_instructor_marks_attendance_and_is_recorded_as_the_marker(): void
    {
        $this->postJson('/api/dashboard/attendance', [
            'studentId' => 'REG-2026-001', 'date' => '2026-12-01', 'status' => 'Present', 'sessionId' => 'AM',
        ], $this->bearer(User::find('usr-002')))
            ->assertCreated()
            ->assertJsonPath('message', 'Attendance recorded.')
            ->assertJsonPath('data.instructorId', 'INS-101')
            ->assertJsonPath('data.date', '2026-12-01')
            ->assertJsonPath('data.sessionId', 'AM');
    }

    public function test_re_marking_the_same_session_updates_instead_of_duplicating(): void
    {
        $admin = $this->bearer(User::find('usr-001'));
        $body = ['studentId' => 'REG-2026-002', 'date' => '2026-12-02', 'status' => 'Late'];

        $this->postJson('/api/dashboard/attendance', $body, $admin)->assertCreated();
        $this->postJson('/api/dashboard/attendance', [...$body, 'status' => 'Present'], $admin)
            ->assertOk()->assertJsonPath('data.status', 'Present')->assertJsonPath('data.sessionId', null);

        $this->assertSame(1, AttendanceRecord::count());
    }

    public function test_marking_is_validated(): void
    {
        $admin = $this->bearer(User::find('usr-001'));
        $this->postJson('/api/dashboard/attendance', ['studentId' => 'REG-0000-000', 'date' => '01/12/2026', 'status' => 'Sick'], $admin)
            ->assertStatus(400)->assertJsonStructure(['errors' => ['studentId', 'date', 'status']]);
    }

    public function test_students_cannot_mark_attendance(): void
    {
        $this->postJson('/api/dashboard/attendance', ['studentId' => 'REG-2026-005', 'date' => '2026-12-01', 'status' => 'Present'], $this->bearer(User::find('usr-003')))
            ->assertStatus(403);
    }

    public function test_query_by_student_and_date(): void
    {
        AttendanceRecord::create(['student_id' => 'REG-2026-001', 'date' => '2026-12-01', 'status' => 'Present']);
        AttendanceRecord::create(['student_id' => 'REG-2026-001', 'date' => '2026-12-02', 'status' => 'Absent']);
        AttendanceRecord::create(['student_id' => 'REG-2026-002', 'date' => '2026-12-01', 'status' => 'Late']);
        $admin = $this->bearer(User::find('usr-001'));

        $this->getJson('/api/dashboard/attendance?studentId=REG-2026-001', $admin)
            ->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('studentId', 'REG-2026-001')
            ->assertJsonPath('data.0.date', '2026-12-02');
        $this->getJson('/api/dashboard/attendance?date=2026-12-01', $admin)->assertJsonCount(2, 'data')->assertJsonPath('date', '2026-12-01');
        $this->getJson('/api/dashboard/attendance?studentId=REG-2026-001&date=2026-12-02', $admin)
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.status', 'Absent');
    }

    public function test_a_student_sees_only_their_own_records(): void
    {
        AttendanceRecord::create(['student_id' => 'REG-2026-005', 'date' => '2026-12-01', 'status' => 'Present']);
        AttendanceRecord::create(['student_id' => 'REG-2026-001', 'date' => '2026-12-01', 'status' => 'Absent']);
        $student = $this->bearer(User::find('usr-003'));

        $this->getJson('/api/dashboard/attendance', $student)
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.studentId', 'REG-2026-005');
        $this->getJson('/api/dashboard/attendance?studentId=REG-2026-001', $student)->assertStatus(403);
    }

    public function test_requires_authentication(): void
    {
        $this->getJson('/api/dashboard/attendance')->assertStatus(401);
        $this->postJson('/api/dashboard/attendance', [])->assertStatus(401);
    }
}
