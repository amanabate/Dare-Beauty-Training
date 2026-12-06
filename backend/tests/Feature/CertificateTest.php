<?php

namespace Tests\Feature;

use App\Models\Certificate;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CertificateTest extends TestCase
{
    use RefreshDatabase;

    private array $admin;

    private array $instructor;

    /** Bethlehem Worku (usr-003), REG-2026-005: Graduated, Hair Dressing & Styling, Highly Competent. */
    private array $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->admin = $this->bearer(User::find('usr-001'));
        $this->instructor = $this->bearer(User::find('usr-002'));
        $this->student = $this->bearer(User::find('usr-003'));
    }

    private function issue(array $ids = ['REG-2026-005'], array $extra = [])
    {
        return $this->postJson('/api/dashboard/certificates', ['studentIds' => $ids, 'completionDate' => '2026-07-30', ...$extra], $this->admin);
    }

    public function test_admin_issues_a_certificate_from_the_students_record(): void
    {
        $eligible = collect($this->getJson('/api/dashboard/certificates', $this->admin)->assertOk()->json('eligible'))->pluck('id');
        $this->assertContains('REG-2026-005', $eligible);
        $this->assertNotContains('REG-2026-001', $eligible); // still Active

        $cert = $this->issue()->assertCreated()->json('data.0');
        $this->assertMatchesRegularExpression('/^DARE-\d{4}-CERT-0001$/', $cert['number']);
        $this->assertSame('Bethlehem Worku', $cert['holderName']);
        $this->assertSame('Hair Dressing & Styling', $cert['programName']);
        $this->assertSame('6 Months', $cert['programDuration']);
        $this->assertSame('2026-07-30', $cert['completionDate']);
        $this->assertSame('Pass with Distinction', $cert['grade']); // from "Highly Competent"
        $this->assertSame('issued', $cert['status']);
        $this->assertSame(40, strlen($cert['verifyToken']));
        $this->assertSame([0, 0], [$cert['printCount'], $cert['downloadCount']]);

        // Numbers are unique and sequential; the graduate leaves the eligible list.
        $second = $this->issue(['REG-2026-006'], ['grade' => 'Pass'])->assertCreated()->json('data.0');
        $this->assertStringEndsWith('-CERT-0002', $second['number']);
        $this->assertSame('Pass', $second['grade']);
        $eligible = collect($this->getJson('/api/dashboard/certificates', $this->admin)->json('eligible'))->pluck('id');
        $this->assertNotContains('REG-2026-005', $eligible);
    }

    public function test_no_duplicates_and_only_graduates(): void
    {
        $this->issue()->assertCreated();
        $this->issue()->assertStatus(400)->assertJsonPath('skipped.0.message', 'Bethlehem Worku already has a valid certificate for Hair Dressing & Styling.');
        $this->issue(['REG-2026-001'])->assertStatus(400);
        $this->assertSame(1, Certificate::count());

        // A batch issues the eligible ones and reports the rest.
        $res = $this->issue(['REG-2026-006', 'REG-2026-001', 'REG-2026-005'])->assertCreated();
        $this->assertCount(1, $res->json('data'));
        $this->assertCount(2, $res->json('skipped'));

        $this->issue(['REG-2026-007'], ['completionDate' => now()->addDay()->toDateString()])->assertStatus(400);
        $this->issue(['REG-2026-007'], ['grade' => 'Excellent'])->assertStatus(400);
    }

    public function test_the_qr_link_verifies_only_valid_certificates_and_shows_little(): void
    {
        $cert = $this->issue()->json('data.0');

        $public = $this->getJson('/api/public/certificates/'.$cert['verifyToken'])->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->json();
        $this->assertSame('valid', $public['status']);
        $this->assertSame($cert['number'], $public['certificate']['number']);
        $this->assertSame('Bethlehem Worku', $public['certificate']['holderName']);
        // No student ID, phone, email or internal token in the public answer.
        $json = json_encode($public);
        foreach (['REG-2026-005', 'bethlehem@gmail.com', '+251', $cert['verifyToken']] as $private) {
            $this->assertStringNotContainsString($private, $json);
        }

        // Unknown, malformed and guessed codes are never valid.
        $this->getJson('/api/public/certificates/'.str_repeat('a', 40))->assertNotFound()->assertJsonPath('status', 'not_found');
        $this->getJson('/api/public/certificates/'.$cert['number'])->assertNotFound();

        // Revoked: no longer valid, and the holder's details are no longer shown.
        $this->postJson("/api/dashboard/certificates/{$cert['number']}/revoke", ['reason' => 'Issued in error'], $this->admin)
            ->assertOk()->assertJsonPath('data.status', 'revoked')->assertJsonPath('data.verifyToken', null);
        $public = $this->getJson('/api/public/certificates/'.$cert['verifyToken'])->assertOk()->json();
        $this->assertSame('revoked', $public['status']);
        $this->assertArrayNotHasKey('holderName', $public['certificate']);

        // After revoking, a new certificate can be issued (with a new number and code).
        $this->assertSame('REG-2026-005', $this->issue()->assertCreated()->json('data.0.studentId'));
    }

    public function test_reissue_replaces_the_certificate_with_the_corrected_record(): void
    {
        $old = $this->issue()->json('data.0');
        Student::find('REG-2026-005')->update(['name' => 'Bethlehem Worku Alemu']);

        $res = $this->postJson("/api/dashboard/certificates/{$old['number']}/reissue", ['reason' => 'Name corrected'], $this->admin)->assertCreated();
        $this->assertSame('Bethlehem Worku Alemu', $res->json('data.holderName'));
        $this->assertSame('2026-07-30', $res->json('data.completionDate'));
        $this->assertNotSame($old['number'], $res->json('data.number'));
        $this->assertSame('replaced', $res->json('replaced.status'));
        $this->assertSame($res->json('data.number'), $res->json('replaced.replacedBy'));

        $this->assertSame('replaced', $this->getJson('/api/public/certificates/'.$old['verifyToken'])->json('status'));
        $this->assertSame('valid', $this->getJson('/api/public/certificates/'.$res->json('data.verifyToken'))->json('status'));
        // The printed name stays what was printed on the old certificate.
        $this->assertSame('Bethlehem Worku', Certificate::find($old['number'])->holder_name);

        $this->postJson("/api/dashboard/certificates/{$old['number']}/reissue", [], $this->admin)->assertStatus(400);
        $this->postJson("/api/dashboard/certificates/{$old['number']}/revoke", ['reason' => 'x again'], $this->admin)->assertStatus(400);
    }

    public function test_student_sees_and_tracks_only_their_own_valid_certificate(): void
    {
        $this->assertSame([], $this->getJson('/api/student/certificates', $this->student)->assertOk()->json('data'));
        $this->assertTrue($this->getJson('/api/student/certificates', $this->student)->json('graduated'));

        $mine = $this->issue()->json('data.0');
        $other = $this->issue(['REG-2026-006'])->json('data.0');

        $data = $this->getJson('/api/student/certificates', $this->student)->json('data');
        $this->assertCount(1, $data);
        $this->assertSame($mine['number'], $data[0]['number']);
        $this->assertNotNull($data[0]['verifyToken']);

        $this->postJson("/api/student/certificates/{$mine['number']}/activity", ['action' => 'download'], $this->student)->assertOk();
        $this->postJson("/api/student/certificates/{$other['number']}/activity", ['action' => 'download'], $this->student)->assertNotFound();
        $this->postJson("/api/dashboard/certificates/{$mine['number']}/activity", ['action' => 'print'], $this->admin)->assertOk();
        $c = Certificate::find($mine['number']);
        $this->assertSame([1, 1], [$c->download_count, $c->print_count]);

        $this->postJson("/api/dashboard/certificates/{$mine['number']}/revoke", ['reason' => 'Issued in error'], $this->admin);
        $this->assertSame([], $this->getJson('/api/student/certificates', $this->student)->json('data'));
    }

    public function test_only_admins_manage_certificates(): void
    {
        $this->getJson('/api/dashboard/certificates', $this->instructor)->assertForbidden();
        $this->getJson('/api/dashboard/certificates', $this->student)->assertForbidden();
        $this->postJson('/api/dashboard/certificates', ['studentIds' => ['REG-2026-005'], 'completionDate' => '2026-07-30'], $this->student)->assertForbidden();
        $this->getJson('/api/dashboard/certificates')->assertUnauthorized();
    }
}
