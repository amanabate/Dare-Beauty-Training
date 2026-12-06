<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Student;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AttendanceMatrixTest extends TestCase
{
    use RefreshDatabase;

    private const LAT = 8.9950000;

    private const LNG = 38.7900000;

    private array $admin;

    /** Selamawit (INS-101) teaches Hair Dressing & Styling: Abebe (001) and Bethlehem (005). */
    private array $instructor;

    /** Abebe Kebede, REG-2026-001, Active. */
    private array $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        // Monday 7 Dec 2026, 10:00 in Addis Ababa.
        Carbon::setTestNow('2026-12-07 07:00:00');
        $this->admin = $this->bearer(User::find('usr-001'));
        $this->instructor = $this->bearer(User::find('usr-002'));
        $user = User::factory()->role(User::ROLE_STUDENT)->create(['full_name' => 'Abebe Kebede']);
        Student::find('REG-2026-001')->update(['user_id' => $user->id]);
        $this->student = $this->bearer($user);

        $this->putJson('/api/dashboard/attendance-settings', [
            'latitude' => self::LAT, 'longitude' => self::LNG, 'radiusM' => 100, 'maxAccuracyM' => 50,
            'maxLocationAgeS' => 60, 'checkInOpens' => '06:00', 'checkInCloses' => '18:00',
            'lateAfter' => '08:45', 'checkInDays' => [1, 2, 3, 4, 5, 6],
        ], $this->admin)->assertOk();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function scan(): void
    {
        $token = $this->postJson('/api/dashboard/attendance-qr', [], $this->admin)->assertCreated()->json('data.active.token');
        $this->postJson('/api/student/attendance/check-in', [
            'qr' => $token, 'latitude' => self::LAT + 0.0003, 'longitude' => self::LNG + 0.0002,
            'accuracy' => 12, 'locationTimestamp' => now()->subSeconds(5)->getTimestampMs(),
        ], $this->student)->assertCreated();
    }

    private function row(array $as, string $id = 'REG-2026-001'): array
    {
        $students = $this->getJson('/api/attendance/matrix?year=2026', $as)->assertOk()->json('students');

        return collect($students)->firstWhere('id', $id);
    }

    public function test_a_qr_scan_fills_the_students_matrix_at_once_for_everyone(): void
    {
        // Nothing recorded yet: an empty matrix, no rate.
        $this->assertSame([], $this->row($this->student)['records']);
        $this->assertNull($this->getJson('/api/attendance/matrix', $this->student)->json('trackingFrom'));

        $this->scan();

        $data = $this->getJson('/api/attendance/matrix?year=2026', $this->student)->assertOk()->json();
        $this->assertSame('2026-12-07', $data['today']);
        $this->assertSame('2026-12-07', $data['trackingFrom']);
        $this->assertSame([1, 2, 3, 4, 5, 6], $data['classDays']);
        $this->assertFalse($data['canMark']);
        $this->assertCount(1, $data['students']); // a student sees only themselves
        $cell = $data['students'][0]['records']['2026-12-07'];
        $this->assertSame('late', $cell['status']); // 10:00 is after 08:45
        $this->assertSame('qr', $cell['method']);
        $this->assertNotNull($cell['checkedInAt']);

        // The admin and the student's instructor see the same cell.
        $this->assertSame('late', $this->row($this->admin)['records']['2026-12-07']['status']);
        $this->assertSame('late', $this->row($this->instructor)['records']['2026-12-07']['status']);
        $this->assertSame(100, $this->row($this->admin)['totals']['rate']);
        $this->assertSame(100, Student::find('REG-2026-001')->attendance);
    }

    public function test_passed_class_days_without_a_record_count_as_absent(): void
    {
        $this->scan(); // Monday: tracking starts today

        // Wednesday: Tuesday passed with no check-in → absent; Sunday is not a class day.
        Carbon::setTestNow('2026-12-09 07:00:00');
        $totals = $this->row($this->admin)['totals'];
        $this->assertSame(['classDays' => 2, 'present' => 0, 'late' => 1, 'absent' => 1, 'rate' => 50], $totals);
    }

    public function test_staff_mark_correct_and_clear_days_and_the_rate_follows(): void
    {
        $this->scan();

        $this->postJson('/api/attendance/matrix/mark', ['studentId' => 'REG-2026-001', 'date' => '2026-12-07', 'status' => 'present'], $this->instructor)
            ->assertOk()->assertJsonPath('data.record.status', 'present')->assertJsonPath('data.record.method', 'manual')
            ->assertJsonPath('data.record.markedBy', 'Selamawit Abera');

        $this->postJson('/api/attendance/matrix/mark', ['studentId' => 'REG-2026-001', 'date' => '2026-12-05', 'status' => 'absent'], $this->admin)
            ->assertOk()->assertJsonPath('data.totals.absent', 1)->assertJsonPath('data.totals.rate', 50);
        $this->assertSame(50, Student::find('REG-2026-001')->attendance);
        $this->assertSame('absent', $this->row($this->student)['records']['2026-12-05']['status']);

        $this->postJson('/api/attendance/matrix/mark', ['studentId' => 'REG-2026-001', 'date' => '2026-12-05', 'status' => 'clear'], $this->admin)
            ->assertOk()->assertJsonPath('data.record', null);
        $this->assertSame(1, AttendanceRecord::count());
    }

    public function test_marking_is_limited_to_own_students_staff_and_past_days(): void
    {
        $mark = fn (array $as, array $body) => $this->postJson('/api/attendance/matrix/mark', $body + ['date' => '2026-12-07', 'status' => 'present'], $as);

        // Tigist studies makeup: not Selamawit's student.
        $mark($this->instructor, ['studentId' => 'REG-2026-002'])->assertForbidden();
        $mark($this->student, ['studentId' => 'REG-2026-001'])->assertForbidden();
        $mark($this->admin, ['studentId' => 'REG-2026-001', 'date' => '2026-12-08'])->assertStatus(400);
        $mark($this->admin, ['studentId' => 'REG-2026-001', 'status' => 'excellent'])->assertStatus(400);

        // The instructor's matrix lists only their students.
        $ids = collect($this->getJson('/api/attendance/matrix', $this->instructor)->json('students'))->pluck('id');
        $this->assertContains('REG-2026-001', $ids);
        $this->assertNotContains('REG-2026-002', $ids);
    }
}
