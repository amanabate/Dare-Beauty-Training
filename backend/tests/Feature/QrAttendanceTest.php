<?php

namespace Tests\Feature;

use App\Models\AttendanceCheckIn;
use App\Models\AttendanceQrCode;
use App\Models\AttendanceRecord;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Institute-wide QR attendance: one code, GPS-verified check-in, audit log. */
class QrAttendanceTest extends TestCase
{
    use RefreshDatabase;

    // The institute (Addis Ababa) and a point ~40 m away.
    private const LAT = 8.9950000;

    private const LNG = 38.7900000;

    private array $admin;

    private array $student;

    private User $studentUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        // Monday 7 Dec 2026, 10:00 in Addis Ababa (UTC+3).
        Carbon::setTestNow('2026-12-07 07:00:00');
        $this->admin = $this->bearer(User::find('usr-001'));

        // An enrolled (Active) student with their own account.
        $this->studentUser = User::factory()->role(User::ROLE_STUDENT)->create(['full_name' => 'Abebe Kebede']);
        Student::find('REG-2026-001')->update(['user_id' => $this->studentUser->id]);
        $this->student = $this->bearer($this->studentUser);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function configure(array $overrides = []): void
    {
        $this->putJson('/api/dashboard/attendance-settings', array_merge([
            'latitude' => self::LAT,
            'longitude' => self::LNG,
            'radiusM' => 100,
            'maxAccuracyM' => 50,
            'maxLocationAgeS' => 60,
            'checkInOpens' => '06:00',
            'checkInCloses' => '18:00',
            'lateAfter' => '08:45',
            'checkInDays' => [1, 2, 3, 4, 5, 6],
        ], $overrides), $this->admin)->assertOk();
    }

    private function generate(): string
    {
        return $this->postJson('/api/dashboard/attendance-qr', [], $this->admin)->assertCreated()->json('data.active.token');
    }

    private function checkIn(string $qr, array $location = [], ?array $as = null)
    {
        return $this->postJson('/api/student/attendance/check-in', array_merge([
            'qr' => $qr,
            'latitude' => self::LAT + 0.0003,   // ~33 m north
            'longitude' => self::LNG + 0.0002,  // ~22 m east
            'accuracy' => 12,
            'locationTimestamp' => now()->subSeconds(5)->getTimestampMs(),
        ], $location), $as ?? $this->student);
    }

    public function test_a_student_checks_in_by_scanning_the_institute_code_on_site(): void
    {
        $this->configure();
        $token = $this->generate();

        $this->checkIn("https://darebeauty.example/attend?code={$token}") // the link a phone camera reads
            ->assertCreated()
            ->assertJsonPath('data.status', 'Late')   // 10:00 is after 08:45
            ->assertJsonPath('data.method', 'qr')
            ->assertJsonPath('data.date', '2026-12-07');

        $record = AttendanceRecord::where('student_id', 'REG-2026-001')->first();
        $this->assertSame('qr', $record->method);
        $this->assertNotNull($record->checked_in_at);
        $this->assertDatabaseHas('attendance_check_ins', ['student_id' => 'REG-2026-001', 'result' => 'accepted', 'attendance_record_id' => $record->id]);
        $this->assertLessThan(100, AttendanceCheckIn::first()->distance_m);

        // The existing attendance list shows it (no separate module).
        $this->getJson('/api/dashboard/attendance?studentId=REG-2026-001', $this->admin)
            ->assertJsonPath('data.0.method', 'qr')->assertJsonPath('data.0.status', 'Late');
        $this->getJson('/api/student/attendance/today', $this->student)
            ->assertJsonPath('data.record.status', 'Late')->assertJsonPath('data.open', true);
    }

    public function test_on_time_is_present_and_a_second_scan_the_same_day_is_refused(): void
    {
        Carbon::setTestNow('2026-12-07 05:00:00'); // 08:00 Addis
        $this->configure();
        $token = $this->generate();

        $this->checkIn($token)->assertCreated()->assertJsonPath('data.status', 'Present');
        $this->checkIn($token)->assertStatus(409)->assertJsonPath('reason', 'already_checked_in');
        $this->assertSame(1, AttendanceRecord::where('student_id', 'REG-2026-001')->count());
    }

    public function test_one_code_for_everyone_and_regenerating_kills_the_old_one(): void
    {
        $this->configure();
        $old = $this->generate();
        $new = $this->generate();

        $this->assertNotSame($old, $new);
        $this->assertSame(1, AttendanceQrCode::where('status', 'active')->count());
        $this->assertSame('replaced', AttendanceQrCode::where('token_hash', AttendanceQrCode::hashToken($old))->value('status'));

        $this->checkIn($old)->assertStatus(422)->assertJsonPath('reason', 'qr_replaced');
        $this->checkIn($new)->assertCreated();

        // Another student uses the very same code.
        $other = User::factory()->role(User::ROLE_STUDENT)->create();
        Student::find('REG-2026-002')->update(['user_id' => $other->id]);
        $this->checkIn($new, [], $this->bearer($other))->assertCreated();

        // The admin sees the active code again, and the history.
        $this->getJson('/api/dashboard/attendance-qr', $this->admin)->assertOk()
            ->assertJsonPath('data.active.token', $new)
            ->assertJsonPath('data.history.0.status', 'active')
            ->assertJsonPath('data.history.0.acceptedCount', 2)
            ->assertJsonPath('data.history.1.status', 'replaced');
    }

    public function test_deactivated_code_stops_check_in_until_a_new_one_is_made(): void
    {
        $this->configure();
        $token = $this->generate();
        $this->postJson('/api/dashboard/attendance-qr/deactivate', [], $this->admin)->assertOk()->assertJsonPath('data.active', null);
        $this->postJson('/api/dashboard/attendance-qr/deactivate', [], $this->admin)->assertStatus(404);

        $this->checkIn($token)->assertStatus(422)->assertJsonPath('reason', 'qr_inactive');
        $this->getJson('/api/student/attendance/today', $this->student)->assertJsonPath('data.open', false)->assertJsonPath('data.closedReason', 'no_qr');
    }

    public function test_location_must_be_real_accurate_fresh_and_on_site(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->configure();
        $token = $this->generate();

        $cases = [
            'location_missing' => ['latitude' => null],
            'location_suspicious' => ['latitude' => 0, 'longitude' => 0],
            'location_inaccurate' => ['accuracy' => 250],
            'location_stale' => ['locationTimestamp' => now()->subMinutes(5)->getTimestampMs()],
        ];
        foreach ($cases as $reason => $location) {
            $this->checkIn($token, $location)->assertStatus(422)->assertJsonPath('reason', $reason);
        }
        // Zero accuracy (typical of mock-location apps) and a reading from the future.
        $this->checkIn($token, ['accuracy' => 0])->assertJsonPath('reason', 'location_suspicious');
        $this->checkIn($token, ['locationTimestamp' => now()->addMinutes(5)->getTimestampMs()])->assertJsonPath('reason', 'location_suspicious');

        // ~1.1 km away.
        $this->checkIn($token, ['latitude' => self::LAT + 0.01])
            ->assertStatus(422)->assertJsonPath('reason', 'out_of_range')
            ->assertJsonFragment(['error' => 'You are about 1.1 km from the institute. Check-in only works within 100 m of Dare Beauty Institute.']);

        $this->assertSame(0, AttendanceRecord::count());
        $this->assertSame(7, AttendanceCheckIn::where('result', 'rejected')->count());
    }

    public function test_an_impossible_jump_in_location_is_refused(): void
    {
        $this->configure();
        $token = $this->generate();

        // Out of range in Bahir Dar (~490 km away)…
        $this->checkIn($token, ['latitude' => 11.59, 'longitude' => 37.39])->assertJsonPath('reason', 'out_of_range');
        // …then "at the institute" 20 seconds later.
        Carbon::setTestNow(now()->addSeconds(20));
        $this->checkIn($token)->assertStatus(422)->assertJsonPath('reason', 'location_suspicious');
    }

    public function test_repeated_attempts_are_rate_limited(): void
    {
        $this->configure();
        $token = $this->generate();
        for ($i = 0; $i < 6; $i++) {
            $this->checkIn($token, ['accuracy' => 400])->assertStatus(422);
        }
        $this->checkIn($token)->assertStatus(429);
    }

    public function test_only_valid_codes_eligible_students_and_open_hours(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $token = $this->generate();

        // Not set up yet.
        $this->checkIn($token)->assertStatus(409)->assertJsonPath('reason', 'not_configured');
        $this->getJson('/api/student/attendance/today', $this->student)->assertJsonPath('data.closedReason', 'not_configured');
        $this->configure();

        // Forged / other QR codes.
        $this->checkIn('https://example.com/some-other-qr')->assertJsonPath('reason', 'qr_invalid');
        $this->checkIn(AttendanceQrCode::PREFIX.'made-up-token')->assertJsonPath('reason', 'qr_invalid');

        // Closed on Sunday and after hours.
        Carbon::setTestNow('2026-12-13 07:00:00');
        $this->checkIn($token)->assertJsonPath('reason', 'outside_hours');
        Carbon::setTestNow('2026-12-07 17:00:00'); // 20:00 Addis
        $this->checkIn($token)->assertJsonPath('reason', 'outside_hours');
        Carbon::setTestNow('2026-12-07 07:00:00');

        // Graduated students and unlinked accounts cannot check in; other roles are refused.
        Student::find('REG-2026-001')->update(['status' => 'Graduated']);
        $this->checkIn($token)->assertStatus(403)->assertJsonPath('reason', 'not_eligible');
        $this->checkIn($token, [], $this->bearer(User::factory()->role(User::ROLE_STUDENT)->create()))
            ->assertStatus(403)->assertJsonPath('reason', 'not_linked');
        $this->checkIn($token, [], $this->admin)->assertStatus(403);
    }

    public function test_admin_only_management_validation_and_audit_log(): void
    {
        $this->postJson('/api/dashboard/attendance-qr', [], $this->student)->assertStatus(403);
        $this->getJson('/api/dashboard/attendance-qr', $this->bearer(User::find('usr-002')))->assertStatus(403);

        $this->putJson('/api/dashboard/attendance-settings', ['latitude' => 120], $this->admin)
            ->assertStatus(400)->assertJsonValidationErrors(['latitude', 'longitude', 'radiusM', 'checkInDays']);
        $this->configure();
        $this->putJson('/api/dashboard/attendance-settings', [
            'latitude' => self::LAT, 'longitude' => self::LNG, 'radiusM' => 100, 'maxAccuracyM' => 50, 'maxLocationAgeS' => 60,
            'checkInOpens' => '18:00', 'checkInCloses' => '06:00', 'checkInDays' => [1],
        ], $this->admin)->assertStatus(422);

        // The token is never exposed through the history or audit log, only as the active code.
        $token = $this->generate();
        $this->checkIn($token, ['accuracy' => 400]);
        $this->checkIn($token);
        $log = $this->getJson('/api/dashboard/attendance-check-ins?date=2026-12-07', $this->admin)->assertOk()->json('data');
        $this->assertCount(2, $log);
        $this->assertSame(['accepted', 'rejected'], array_column($log, 'result'));
        $this->assertSame('Abebe Kebede', $log[0]['studentName']);
        $this->getJson('/api/dashboard/attendance-check-ins?result=rejected', $this->admin)->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.reason', 'location_inaccurate');
        $this->assertStringNotContainsString($token, json_encode($log));
        $this->assertStringNotContainsString($token, (string) \DB::table('attendance_qr_codes')->value('token'));
    }
}
