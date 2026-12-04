<?php

namespace Tests\Feature;

use App\Models\Application;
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
            ->assertJsonPath('message', 'Application submitted.')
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
            ->assertJson(['id' => 'APP-8801', 'status' => 'Approved', 'message' => 'Application approved.'])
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
}
