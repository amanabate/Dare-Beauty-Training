<?php

namespace Tests\Feature;

use App\Models\Student;
use App\Models\StudentIdCard;
use App\Models\User;
use App\Services\StudentIdCards;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class StudentIdCardTest extends TestCase
{
    use RefreshDatabase;

    private array $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->admin = $this->bearer(User::find('usr-001'));
    }

    private function newStudent(array $overrides = []): string
    {
        return $this->postJson('/api/dashboard/students', [
            'name' => 'Lensa Tolesa',
            'course' => 'Nail Care Technology',
            'duration' => '3 Months',
            ...$overrides,
        ], $this->admin)->assertCreated()->json('data.id');
    }

    public function test_a_registered_student_gets_one_card_automatically(): void
    {
        $id = $this->newStudent(['regDate' => '2026-12-06']);

        $cards = StudentIdCard::where('student_id', $id)->get();
        $this->assertCount(1, $cards);
        $card = $cards->first();
        $this->assertMatchesRegularExpression('/^DBI-\d{4}-\d{5}$/', $card->id);
        $this->assertSame($id, $card->active_student_id);
        $this->assertSame(1, $card->version);
        $this->assertSame('2026/27', $card->academic_year);
        $this->assertSame('registration', $card->issue_reason);
        $this->assertNull($card->issued_by); // automatic, no approval step
        $this->assertSame(Student::find($id)->course, $card->program_name);
    }

    public function test_approving_an_application_issues_the_new_students_card(): void
    {
        $studentId = $this->patchJson('/api/applications/APP-8801/approve', [], $this->admin)->assertOk()->json('student.id');

        $this->assertSame(1, StudentIdCard::where('active_student_id', $studentId)->count());
        // Approving again does not issue a second card.
        $this->patchJson('/api/applications/APP-8801/approve', [], $this->admin)->assertOk();
        $this->assertSame(1, StudentIdCard::where('student_id', $studentId)->count());
    }

    public function test_listing_issues_missing_cards_once_and_never_duplicates(): void
    {
        StudentIdCard::query()->delete(); // e.g. students from before ID cards existed
        $total = Student::count();

        $this->getJson('/api/dashboard/id-cards', $this->admin)->assertOk()
            ->assertJsonPath('summary.students', $total)
            ->assertJsonPath('summary.issued', $total)
            ->assertJsonPath('summary.missing', 0)
            ->assertJsonPath('data.0.card.issueReason', 'backfill')
            ->assertJsonStructure(['data' => [['student' => ['id', 'name', 'program', 'status', 'hasPhoto'], 'card' => ['cardNumber', 'academicYear', 'version', 'printCount', 'outdated']]]]);
        $this->getJson('/api/dashboard/id-cards', $this->admin)->assertOk();
        app(StudentIdCards::class)->ensureFor(Student::first());

        $this->assertSame($total, StudentIdCard::count());
    }

    public function test_the_database_refuses_a_second_active_card(): void
    {
        $student = Student::first();
        app(StudentIdCards::class)->ensureFor($student);

        $this->expectException(QueryException::class);
        StudentIdCard::create([
            'student_id' => $student->id, 'active_student_id' => $student->id, 'version' => 9,
            'academic_year' => '2026/27', 'holder_name' => 'x', 'issue_reason' => 'registration', 'issued_at' => now(),
        ]);
    }

    public function test_a_failed_generation_does_not_block_registration_and_is_retried(): void
    {
        $this->app->instance(StudentIdCards::class, new class extends StudentIdCards
        {
            public function ensureFor(Student $student, string $reason = 'registration', ?User $by = null): StudentIdCard
            {
                throw new \RuntimeException('disk full');
            }
        });
        $id = $this->newStudent();
        $this->assertSame(0, StudentIdCard::where('student_id', $id)->count());

        // Working again: the retry (scheduler or opening the cards) issues it.
        $this->app->forgetInstance(StudentIdCards::class);
        $this->artisan('id-cards:ensure')->assertSuccessful();
        $this->assertSame(1, StudentIdCard::where('active_student_id', $id)->count());
    }

    public function test_admin_regenerates_a_card_and_history_is_kept(): void
    {
        $id = $this->newStudent();
        $old = StudentIdCard::where('active_student_id', $id)->value('id');

        // Name changed after issue: the card is flagged as outdated.
        $this->patchJson("/api/dashboard/students/{$id}", ['name' => 'Lensa T. Gemechu'], $this->admin)->assertOk();
        $row = collect($this->getJson('/api/dashboard/id-cards', $this->admin)->json('data'))->firstWhere('student.id', $id);
        $this->assertTrue($row['card']['outdated']);

        Carbon::setTestNow(now()->addMinute());
        $this->postJson("/api/dashboard/id-cards/{$id}/regenerate", ['reason' => 'Name corrected'], $this->admin)->assertOk()
            ->assertJsonPath('data.card.version', 2)
            ->assertJsonPath('data.card.holderName', 'Lensa T. Gemechu')
            ->assertJsonPath('data.card.outdated', false)
            ->assertJsonPath('data.card.issuedBy', User::find('usr-001')->full_name)
            ->assertJsonPath('data.cardsIssued', 2);
        Carbon::setTestNow();

        $history = $this->getJson("/api/dashboard/id-cards/{$id}/history", $this->admin)->assertOk()->json('data');
        $this->assertCount(2, $history);
        $this->assertSame('active', $history[0]['status']);
        $this->assertSame('replaced', $history[1]['status']);
        $this->assertSame($old, $history[1]['cardNumber']);
        $this->assertSame('Name corrected', $history[1]['replaceReason']);
        $this->assertNotSame($old, $history[0]['cardNumber']);
        $this->assertSame(1, StudentIdCard::where('active_student_id', $id)->count());
    }

    public function test_prints_and_downloads_are_tracked(): void
    {
        $id = $this->newStudent();
        $card = StudentIdCard::where('active_student_id', $id)->value('id');

        $this->postJson('/api/dashboard/id-cards/activity', ['cards' => [$card], 'action' => 'print'], $this->admin)->assertOk()->assertJsonPath('updated', 1);
        $this->postJson('/api/dashboard/id-cards/activity', ['cards' => [$card, 'DBI-0000-00000'], 'action' => 'download'], $this->admin)->assertOk()->assertJsonPath('updated', 1);
        $this->postJson('/api/dashboard/id-cards/activity', ['cards' => [$card], 'action' => 'shred'], $this->admin)->assertStatus(400);

        $fresh = StudentIdCard::find($card);
        $this->assertSame(1, $fresh->print_count);
        $this->assertSame(1, $fresh->download_count);
        $this->assertNotNull($fresh->last_printed_at);
    }

    public function test_photo_upload_view_and_remove(): void
    {
        Storage::fake('local');
        $id = $this->newStudent();

        $this->post("/api/dashboard/students/{$id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 300, 400)], $this->admin + ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('hasPhoto', true);
        $path = Student::find($id)->photo_path;
        Storage::disk('local')->assertExists($path);
        $this->get("/api/dashboard/students/{$id}/photo", $this->admin)->assertOk();
        $this->getJson("/api/dashboard/students/{$id}", $this->admin)->assertJsonPath('data.hasPhoto', true);

        $this->post("/api/dashboard/students/{$id}/photo", ['photo' => UploadedFile::fake()->create('cv.pdf', 10, 'application/pdf')], $this->admin + ['Accept' => 'application/json'])
            ->assertStatus(400);

        $this->deleteJson("/api/dashboard/students/{$id}/photo", [], $this->admin)->assertOk();
        Storage::disk('local')->assertMissing($path);
        $this->getJson("/api/dashboard/students/{$id}/photo", $this->admin)->assertStatus(404);
    }

    public function test_a_students_own_profile_photo_is_the_photo_on_their_id_card(): void
    {
        Storage::fake('local');
        $student = $this->bearer(User::find('usr-003')) + ['Accept' => 'application/json']; // Bethlehem, REG-2026-005

        $this->getJson('/api/student/photo', $student)->assertStatus(404);
        $this->post('/api/student/photo', ['photo' => UploadedFile::fake()->image('me.png', 600, 800)], $student)
            ->assertOk()->assertJsonPath('hasPhoto', true);
        $path = Student::find('REG-2026-005')->photo_path;
        Storage::disk('local')->assertExists($path);

        // The student sees it, and so does the admin's ID card for that student.
        $this->get('/api/student/photo', $student)->assertOk();
        $this->get('/api/dashboard/students/REG-2026-005/photo', $this->admin)->assertOk();
        $row = collect($this->getJson('/api/dashboard/id-cards', $this->admin)->json('data'))->firstWhere('student.id', 'REG-2026-005');
        $this->assertTrue($row['student']['hasPhoto']);
        $this->getJson('/api/student/me', $student)->assertJsonPath('data.hasPhoto', true);

        // A new photo replaces the old file.
        $this->post('/api/student/photo', ['photo' => UploadedFile::fake()->image('new.jpg', 600, 800)], $student)->assertOk();
        Storage::disk('local')->assertMissing($path);

        // Only photos; other people cannot use the student endpoint.
        $this->post('/api/student/photo', ['photo' => UploadedFile::fake()->create('cv.pdf', 10, 'application/pdf')], $student)->assertStatus(400);
        $this->post('/api/student/photo', ['photo' => UploadedFile::fake()->image('x.jpg')], $this->bearer(User::find('usr-002')) + ['Accept' => 'application/json'])->assertStatus(403);

        $this->deleteJson('/api/student/photo', [], $student)->assertOk();
        $this->assertNull(Student::find('REG-2026-005')->photo_path);
    }

    public function test_deleting_a_student_removes_their_cards(): void
    {
        $id = $this->newStudent();
        $this->deleteJson("/api/dashboard/students/{$id}", [], $this->admin)->assertOk();
        $this->assertSame(0, StudentIdCard::where('student_id', $id)->count());
    }

    public function test_only_admins_manage_id_cards(): void
    {
        $this->getJson('/api/dashboard/id-cards')->assertStatus(401);
        $this->getJson('/api/dashboard/id-cards', $this->bearer(User::find('usr-002')))->assertStatus(403);
        $this->getJson('/api/dashboard/id-cards', $this->bearer(User::find('usr-003')))->assertStatus(403);
        $this->postJson('/api/dashboard/id-cards/REG-2026-001/regenerate', [], $this->bearer(User::find('usr-003')))->assertStatus(403);
        $this->getJson('/api/dashboard/students/REG-2026-001/photo', $this->bearer(User::find('usr-003')))->assertStatus(403);
    }

    public function test_academic_year_runs_september_to_august(): void
    {
        $this->assertSame('2026/27', StudentIdCards::academicYear(Carbon::parse('2026-09-01')));
        $this->assertSame('2025/26', StudentIdCards::academicYear(Carbon::parse('2026-08-31')));
    }
}
