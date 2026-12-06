<?php

namespace Tests\Feature;

use App\Models\Application;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ApplicationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function form(array $overrides = []): array
    {
        return array_merge([
            'fullName' => 'Lensa Tolesa',
            'email' => 'lensa@example.com',
            'phone' => '+251 91 000 1111',
            'password' => 'secret123',
            'programId' => 'makeup-artistry',
            'duration' => '6 Months',
            'gender' => 'female',
            'preferredShift' => 'weekend',
            'educationLevel' => 'Grade 12 Complete',
            'message' => 'ሰላም — looking forward to it',
        ], $overrides);
    }

    public function test_anyone_can_submit_an_application_with_a_receipt(): void
    {
        Storage::fake('local');

        $response = $this->post('/api/applications', $this->form([
            'paymentReceipt' => UploadedFile::fake()->image('receipt.jpg'),
        ]), ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('message', 'Application submitted. You can sign in once it is approved.')
            ->assertJsonPath('data.id', 'APP-8804')
            ->assertJsonPath('data.status', 'Pending Approval')
            ->assertJsonPath('data.message', 'ሰላም — looking forward to it');

        $path = $response->json('receiptPath');
        $this->assertMatchesRegularExpression('#^receipts/receipt-\d+-\w{8}\.jpg$#', $path);
        Storage::disk('local')->assertExists($path);
        $this->assertDatabaseHas('applications', ['id' => 'APP-8804', 'payment_receipt_path' => $path]);
    }

    public function test_receipt_is_optional(): void
    {
        $this->postJson('/api/applications', $this->form())
            ->assertCreated()->assertJsonPath('receiptPath', null);
    }

    public function test_receipt_must_be_an_image_or_pdf_under_5mb(): void
    {
        Storage::fake('local');

        $this->post('/api/applications', $this->form([
            'paymentReceipt' => UploadedFile::fake()->create('big.jpg', 6000, 'image/jpeg'),
        ]), ['Accept' => 'application/json'])->assertStatus(400)->assertJsonStructure(['errors' => ['paymentReceipt']]);

        $this->post('/api/applications', $this->form([
            'paymentReceipt' => UploadedFile::fake()->create('evil.php', 1, 'application/x-php'),
        ]), ['Accept' => 'application/json'])->assertStatus(400);

        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_submission_is_validated(): void
    {
        $this->postJson('/api/applications', ['fullName' => 'X'])
            ->assertStatus(400)->assertJsonStructure(['error', 'errors' => ['phone', 'programId', 'duration']]);
        $this->postJson('/api/applications', $this->form(['preferredShift' => 'night']))->assertStatus(400);
    }

    public function test_admin_lists_applications_newest_first(): void
    {
        $this->getJson('/api/applications', $this->bearer(User::find('usr-001')))
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.id', 'APP-8801')
            ->assertJsonPath('data.0.date', '2026-08-04')
            ->assertJsonPath('data.2.id', 'APP-8803');

        $this->getJson('/api/applications?status=Approved', $this->bearer(User::find('usr-001')))->assertJsonCount(1, 'data');
    }

    public function test_only_admins_can_see_or_review_applications(): void
    {
        $this->getJson('/api/applications')->assertStatus(401);
        $this->getJson('/api/applications', $this->bearer(User::find('usr-002')))->assertStatus(403);
        $this->patchJson('/api/applications/APP-8801/approve', [], $this->bearer(User::find('usr-003')))->assertStatus(403);
        $this->assertSame(Application::STATUS_PENDING, Application::find('APP-8801')->status);
    }

    public function test_admin_approves_and_rejects(): void
    {
        $admin = $this->bearer(User::find('usr-001'));

        $this->patchJson('/api/applications/APP-8801/approve', [], $admin)
            ->assertOk()
            ->assertJson(['id' => 'APP-8801', 'status' => 'Approved'])
            ->assertJsonPath('student.name', Application::find('APP-8801')->full_name)
            ->assertJsonPath('data.reviewedBy', 'usr-001');

        $this->patchJson('/api/applications/APP-8802/reject', [], $admin)
            ->assertOk()->assertJson(['id' => 'APP-8802', 'status' => 'Rejected']);

        $this->assertDatabaseHas('applications', ['id' => 'APP-8801', 'status' => 'Approved', 'reviewed_by' => 'usr-001']);
        $this->assertDatabaseHas('applications', ['id' => 'APP-8802', 'status' => 'Rejected']);
        $this->assertNotNull(Application::find('APP-8801')->reviewed_at);
    }

    public function test_reviewing_an_unknown_application_is_404(): void
    {
        $this->patchJson('/api/applications/APP-0000/approve', [], $this->bearer(User::find('usr-001')))->assertStatus(404);
    }

    public function test_enrolling_creates_the_account_which_opens_once_the_admin_approves(): void
    {
        Storage::fake('local');
        $admin = $this->bearer(User::find('usr-001'));

        // 1. One form: the applicant enrolls and chooses a password; the account is made with it.
        $appId = $this->post('/api/applications', $this->form([
            'duration' => '3 Months (Basic to Intermediate)',
            'paymentMethod' => 'Commercial Bank of Ethiopia',
            'paymentReceipt' => UploadedFile::fake()->image('receipt.jpg'),
        ]), ['Accept' => 'application/json'])->assertCreated()->json('data.id');

        $user = User::where('phone_key', '910001111')->firstOrFail();
        $this->assertSame(User::ROLE_APPLICANT, $user->role);
        $this->assertSame('lensa@example.com', $user->email);
        $this->assertSame($user->id, Application::find($appId)->user_id);

        // 2. Before approval, signing in is refused with "under review" while the payment is checked.
        $this->postJson('/api/auth/signin', ['login' => '0910 001 111', 'password' => 'secret123'])
            ->assertStatus(403)
            ->assertJsonPath('enrollmentStatus', 'under_review')
            ->assertJsonPath('applicationId', $appId)
            ->assertJsonMissingPath('token');

        $this->getJson('/api/applications', $admin)
            ->assertJsonPath('data.0.id', $appId)
            ->assertJsonPath('data.0.program', 'Professional Makeup Artistry')
            ->assertJsonPath('data.0.paymentMethod', 'Commercial Bank of Ethiopia')
            ->assertJsonPath('data.0.hasReceipt', true);
        $this->get("/api/applications/{$appId}/receipt", $admin)->assertOk();

        // 3. Admin approves once: a student record exists and the account becomes a Student account.
        $studentId = $this->patchJson("/api/applications/{$appId}/approve", [], $admin)->assertOk()
            ->assertJsonPath('data.studentId', fn ($id) => str_starts_with($id, 'REG-'))
            ->json('student.id');

        $student = Student::find($studentId);
        $this->assertSame('Lensa Tolesa', $student->name);
        $this->assertSame('Professional Makeup Artistry', $student->course);
        $this->assertSame('3 Months (Basic to Intermediate)', $student->duration);
        $this->assertSame($user->id, $student->user_id);
        $this->assertSame(User::ROLE_STUDENT, $user->fresh()->role);
        $this->getJson('/api/dashboard/students', $admin)->assertJsonFragment(['id' => $studentId, 'name' => 'Lensa Tolesa']);

        // 4. Now the same phone number and password open the student portal.
        $this->postJson('/api/auth/signin', ['login' => '+251910001111', 'password' => 'secret123'])
            ->assertOk()->assertJsonPath('user.role', 'Student');

        // Approving twice does not make a second student.
        $count = Student::count();
        $this->patchJson("/api/applications/{$appId}/reopen", [], $admin)->assertOk()->assertJsonPath('status', 'Pending Approval');

        // Restored to pending: the login is locked again ("under review") until re-approved.
        $this->postJson('/api/auth/signin', ['login' => '0910001111', 'password' => 'secret123'])
            ->assertStatus(403)->assertJsonPath('enrollmentStatus', 'under_review');

        $this->patchJson("/api/applications/{$appId}/approve", [], $admin)->assertOk()->assertJsonPath('student.id', $studentId);
        $this->assertSame($count, Student::count());
        $this->postJson('/api/auth/signin', ['login' => '0910001111', 'password' => 'secret123'])
            ->assertOk()->assertJsonPath('user.role', 'Student');
    }

    public function test_email_is_optional_when_enrolling(): void
    {
        $this->postJson('/api/applications', $this->form(['email' => '']))->assertCreated()->assertJsonPath('data.email', null);
        $this->assertNull(User::where('phone_key', '910001111')->value('email'));
    }

    public function test_enrolling_requires_a_password_and_an_ethiopian_phone(): void
    {
        $this->postJson('/api/applications', $this->form(['password' => '']))->assertStatus(400);
        $this->postJson('/api/applications', $this->form(['password' => '12345']))->assertStatus(400);
        $this->postJson('/api/applications', $this->form(['phone' => '12-34']))
            ->assertStatus(400)
            ->assertJsonPath('error', 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).');
        $this->assertDatabaseMissing('users', ['full_name' => 'Lensa Tolesa']);
    }

    public function test_a_phone_or_email_that_belongs_to_another_account_is_refused(): void
    {
        // usr-003 is the seeded student (0933 445 566).
        $this->postJson('/api/applications', $this->form(['phone' => '0933 445 566']))
            ->assertStatus(409)->assertJsonPath('error', 'This phone number already belongs to an enrolled account. Please sign in instead.');
        $this->postJson('/api/applications', $this->form(['email' => 'ADMIN@darebeauty.edu.et']))
            ->assertStatus(409)->assertJsonPath('error', 'An account with this email already exists.');
        $this->assertDatabaseMissing('applications', ['full_name' => 'Lensa Tolesa']);
    }

    public function test_reject_keeps_the_reason_and_receipt_needs_admin(): void
    {
        $admin = $this->bearer(User::find('usr-001'));
        $this->patchJson('/api/applications/APP-8802/reject', ['reason' => 'Receipt is unreadable'], $admin)
            ->assertOk()->assertJsonPath('data.rejectionReason', 'Receipt is unreadable');
        $this->get('/api/applications/APP-8802/receipt', ['Accept' => 'application/json'])->assertStatus(401);
    }

    public function test_a_rejected_applicant_applies_again_with_the_same_phone_and_password(): void
    {
        $admin = $this->bearer(User::find('usr-001'));
        $first = $this->postJson('/api/applications', $this->form())->assertCreated()->json('data.id');

        // Only one application may wait at a time.
        $this->postJson('/api/applications', $this->form())
            ->assertStatus(409)->assertJsonPath('error', 'You already have an application waiting for approval.');

        $this->patchJson("/api/applications/{$first}/reject", ['reason' => 'Receipt is unreadable'], $admin)->assertOk();
        $this->postJson('/api/auth/signin', ['login' => '0910001111', 'password' => 'secret123'])
            ->assertStatus(403)
            ->assertJsonPath('enrollmentStatus', 'rejected')
            ->assertJsonPath('error', fn ($e) => str_contains($e, 'Receipt is unreadable'));

        // A wrong password does not let someone else apply on this account.
        $this->postJson('/api/applications', $this->form(['password' => 'not-the-password']))->assertStatus(409);

        $second = $this->postJson('/api/applications', $this->form())->assertCreated()->json('data.id');
        $this->assertSame(1, User::where('phone_key', '910001111')->count());
        $this->assertSame(Application::find($first)->user_id, Application::find($second)->user_id);

        $this->patchJson("/api/applications/{$second}/approve", [], $admin)->assertOk();
        $this->postJson('/api/auth/signin', ['login' => '0910001111', 'password' => 'secret123'])
            ->assertOk()->assertJsonPath('user.role', 'Student');
    }

    public function test_an_applicant_account_without_an_application_is_told_to_enroll(): void
    {
        User::factory()->create(['phone' => '0910 222 333', 'password' => 'secret123', 'email' => null]);

        $this->postJson('/api/auth/signin', ['login' => '0910222333', 'password' => 'secret123'])
            ->assertStatus(403)->assertJsonPath('enrollmentStatus', 'not_enrolled');
    }
}
