<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Instructor;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StudentTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->admin = User::find('usr-001');
    }

    public function test_admin_lists_all_seeded_students(): void
    {
        $response = $this->getJson('/api/dashboard/students', $this->bearer($this->admin))
            ->assertOk()
            ->assertJsonCount(8, 'data');

        $this->assertSame('REG-2026-001', $response->json('data.0.id'));
        $this->assertSame('Abebe Kebede', $response->json('data.0.name'));
        $this->assertEquals(2500, $response->json('data.0.balance'));
        $this->assertSame('INS-101', $response->json('data.0.instructorId'));
    }

    public function test_list_can_be_filtered(): void
    {
        $this->getJson('/api/dashboard/students?status=Graduated', $this->bearer($this->admin))->assertJsonCount(3, 'data');
        $this->getJson('/api/dashboard/students?search=chala', $this->bearer($this->admin))
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', 'REG-2026-003');
    }

    public function test_instructors_can_read_students(): void
    {
        $this->getJson('/api/dashboard/students', $this->bearer(User::find('usr-002')))->assertOk();
        $this->getJson('/api/dashboard/students/REG-2026-005', $this->bearer(User::find('usr-002')))
            ->assertOk()
            ->assertJsonPath('data.name', 'Bethlehem Worku')
            ->assertJsonPath('data.userId', 'usr-003')
            ->assertJsonPath('data.instructor.id', 'INS-101');
    }

    public function test_students_and_anonymous_users_cannot_read_the_roster(): void
    {
        $this->getJson('/api/dashboard/students')->assertStatus(401);
        $this->getJson('/api/dashboard/students', $this->bearer(User::find('usr-003')))->assertStatus(403);
    }

    public function test_unknown_student_is_404(): void
    {
        $this->getJson('/api/dashboard/students/REG-9999-999', $this->bearer($this->admin))
            ->assertStatus(404)->assertExactJson(['error' => 'Record not found.']);
    }

    public function test_student_phone_must_be_an_ethiopian_mobile_number(): void
    {
        $base = ['name' => 'Lensa Tolesa', 'course' => 'Nail Care Technology', 'duration' => '3 Months'];
        foreach (['12345', '0811 234 567', '+1 202 555 0100', '09112345', 'abc'] as $bad) {
            $this->postJson('/api/dashboard/students', [...$base, 'phone' => $bad], $this->bearer($this->admin))
                ->assertStatus(400)->assertJsonPath('errors.phone.0', 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).');
        }
        foreach (['0911 234 567', '0711234567', '+251 911 234 567', '+251-711-234-567'] as $i => $good) {
            $this->postJson('/api/dashboard/students', [...$base, 'phone' => $good, 'name' => "Student {$i}"], $this->bearer($this->admin))->assertCreated();
        }
        $this->patchJson('/api/dashboard/students/REG-2026-001', ['phone' => '555'], $this->bearer($this->admin))->assertStatus(400);
    }

    public function test_admin_creates_a_student_with_a_generated_registration_id(): void
    {
        $this->postJson('/api/dashboard/students', [
            'name' => 'Lensa Tolesa',
            'gender' => 'Female',
            'course' => 'Nail Care Technology',
            'duration' => '3 Months',
            'phone' => '+251 91 000 1111',
            'email' => 'lensa@example.com',
            'balance' => 2000,
            'instructorId' => 'INS-104',
        ], $this->bearer($this->admin))
            ->assertCreated()
            ->assertJsonPath('data.id', 'REG-'.now()->year.'-009')
            ->assertJsonPath('data.status', 'Active')
            ->assertJsonPath('data.feeStatus', 'Pending')
            ->assertJsonPath('data.regDate', now()->toDateString());

        // A short course name is saved under the program's exact name and linked to it.
        $this->assertDatabaseHas('students', [
            'email' => 'lensa@example.com', 'instructor_id' => 'INS-104',
            'course' => 'Nail Technology & Nail Art', 'program_id' => 'nail-technology',
        ]);
    }

    public function test_create_validates_input(): void
    {
        $this->postJson('/api/dashboard/students', ['name' => 'X'], $this->bearer($this->admin))
            ->assertStatus(400)->assertJsonStructure(['error', 'errors' => ['course', 'duration']]);

        $this->postJson('/api/dashboard/students', [
            'name' => 'X', 'course' => 'Y', 'duration' => '3 Months', 'email' => 'abebe@gmail.com',
        ], $this->bearer($this->admin))->assertStatus(400)->assertJsonStructure(['errors' => ['email']]);

        $this->postJson('/api/dashboard/students', [
            'name' => 'X', 'course' => 'Y', 'duration' => '3 Months', 'instructorId' => 'INS-999', 'attendance' => 150,
        ], $this->bearer($this->admin))->assertStatus(400)->assertJsonStructure(['errors' => ['instructorId', 'attendance']]);
    }

    public function test_admin_updates_a_student(): void
    {
        $this->patchJson('/api/dashboard/students/REG-2026-001', [
            'feeStatus' => 'Paid', 'balance' => 0, 'status' => 'Graduated',
        ], $this->bearer($this->admin))
            ->assertOk()
            ->assertJsonPath('data.feeStatus', 'Paid')
            ->assertJsonPath('data.status', 'Graduated')
            ->assertJsonPath('data.name', 'Abebe Kebede');

        $this->assertDatabaseHas('students', ['id' => 'REG-2026-001', 'fee_status' => 'Paid', 'status' => 'Graduated']);
    }

    public function test_update_allows_keeping_own_email(): void
    {
        $this->patchJson('/api/dashboard/students/REG-2026-001', ['email' => 'abebe@gmail.com'], $this->bearer($this->admin))->assertOk();
    }

    public function test_instructors_cannot_write_students(): void
    {
        $instructor = $this->bearer(User::find('usr-002'));
        $this->postJson('/api/dashboard/students', ['name' => 'X', 'course' => 'Y', 'duration' => 'Z'], $instructor)->assertStatus(403);
        $this->patchJson('/api/dashboard/students/REG-2026-001', ['status' => 'Graduated'], $instructor)->assertStatus(403);
        $this->deleteJson('/api/dashboard/students/REG-2026-001', [], $instructor)->assertStatus(403);
    }

    public function test_deleting_a_student_cascades_to_attendance_but_keeps_the_instructor(): void
    {
        AttendanceRecord::create(['student_id' => 'REG-2026-001', 'date' => '2026-12-01', 'status' => 'Present', 'instructor_id' => 'INS-101']);

        $this->deleteJson('/api/dashboard/students/REG-2026-001', [], $this->bearer($this->admin))
            ->assertOk()->assertJson(['id' => 'REG-2026-001']);

        $this->assertDatabaseMissing('students', ['id' => 'REG-2026-001']);
        $this->assertDatabaseMissing('attendance_records', ['student_id' => 'REG-2026-001']);
        $this->assertNotNull(Instructor::find('INS-101'));
    }

    public function test_deleting_a_linked_user_unlinks_the_student(): void
    {
        User::find('usr-003')->delete();
        $this->assertNull(Student::find('REG-2026-005')->user_id);
    }

    public function test_a_course_that_is_not_a_program_is_refused(): void
    {
        $this->postJson('/api/dashboard/students', [
            'name' => 'Someone', 'course' => 'Underwater Basket Weaving', 'duration' => '3 Months',
        ], $this->bearer($this->admin))->assertStatus(400)->assertJsonValidationErrors(['course']);
    }

    public function test_a_student_sees_their_own_record_not_someone_elses(): void
    {
        // usr-003 is Bethlehem Worku (REG-2026-005, Hair Dressing & Styling, instructor INS-101).
        $this->getJson('/api/student/me', $this->bearer(User::find('usr-003')))->assertOk()
            ->assertJsonPath('data.id', 'REG-2026-005')
            ->assertJsonPath('data.name', 'Bethlehem Worku')
            ->assertJsonPath('data.program.name', 'Hair Dressing & Styling')
            ->assertJsonPath('data.instructorName', 'Selamawit Abera');

        // Another student account gets its own record, with the program's lead as instructor.
        $user = User::factory()->create(['role' => 'Student', 'full_name' => 'Amanuel Abate']);
        Student::create(['user_id' => $user->id, 'name' => 'Amanuel Abate', 'course' => 'Makeup Artistry', 'duration' => '4 Months', 'reg_date' => '2026-12-06']);
        $this->getJson('/api/student/me', $this->bearer($user))->assertOk()
            ->assertJsonPath('data.name', 'Amanuel Abate')
            ->assertJsonPath('data.course', 'Professional Makeup Artistry')
            ->assertJsonPath('data.instructorName', 'Marta Assefa');

        // Not linked yet → 404; not a student → 403.
        $this->getJson('/api/student/me', $this->bearer(User::factory()->create(['role' => 'Student'])))->assertStatus(404);
        $this->getJson('/api/student/me', $this->bearer($this->admin))->assertStatus(403);
    }
}
