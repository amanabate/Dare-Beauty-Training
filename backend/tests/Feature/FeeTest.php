<?php

namespace Tests\Feature;

use App\Models\FeePayment;
use App\Models\Program;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class FeeTest extends TestCase
{
    use RefreshDatabase;

    private array $admin;

    private array $student; // usr-003 → REG-2026-005, Hair Dressing & Styling, 6 Months, registered 2026-01-10

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Storage::fake('local');
        Carbon::setTestNow('2026-03-20 10:00:00');
        $this->admin = $this->bearer(User::find('usr-001'));
        $this->student = $this->bearer(User::find('usr-003'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function setPlan(string $programId = 'hair-dressing', ?int $fee = 2000, int $months = 3, int $dueDay = 5)
    {
        return $this->putJson("/api/dashboard/fee-plans/{$programId}", ['monthlyFee' => $fee, 'months' => $months, 'dueDay' => $dueDay], $this->admin);
    }

    private function pay(string $month)
    {
        return $this->post('/api/student/fees', [
            'month' => $month,
            'receipt' => UploadedFile::fake()->image('receipt.jpg'),
            'paymentMethod' => 'Telebirr',
            'reference' => 'TX123',
        ], $this->student + ['Accept' => 'application/json']);
    }

    public function test_students_are_linked_to_their_program_even_with_a_shorter_course_name(): void
    {
        $this->assertSame('hair-dressing', Student::find('REG-2026-005')->program_id);
        $this->assertSame(Program::where('name', 'Professional Makeup Artistry')->value('id'), Student::find('REG-2026-002')->program_id);
    }

    public function test_admin_sets_a_plan_per_program(): void
    {
        $this->getJson('/api/dashboard/fee-plans', $this->admin)->assertOk()
            ->assertJsonFragment(['programId' => 'hair-dressing', 'hasPlan' => false]);

        $this->setPlan()->assertOk()->assertJsonPath('data.monthlyFee', 2000)->assertJsonPath('data.dueDay', 5);
        $this->setPlan(dueDay: 31)->assertStatus(400);
        $this->getJson('/api/dashboard/fee-plans', $this->admin)
            ->assertJsonFragment(['programId' => 'hair-dressing', 'monthlyFee' => 2000, 'hasPlan' => true]);

        $this->putJson('/api/dashboard/fee-plans/hair-dressing', ['monthlyFee' => 1, 'months' => 3, 'dueDay' => 5], $this->student)->assertStatus(403);
    }

    public function test_due_dates_follow_the_plan_and_registration_date_automatically(): void
    {
        $this->getJson('/api/student/fees', $this->student)->assertOk()->assertJsonPath('data.installments', []);
        $this->setPlan();

        // Registered 10 Jan, after the 5th → first due 5 Feb; 6 months from the student's own duration.
        $data = $this->getJson('/api/student/fees', $this->student)->assertOk()->json('data');
        $this->assertSame(6, $data['plan']['months']);
        $this->assertSame(
            ['2026-02-05', '2026-03-05', '2026-04-05', '2026-05-05', '2026-06-05', '2026-07-05'],
            array_column($data['installments'], 'dueDate'),
        );
        $this->assertSame(['Overdue', 'Overdue', 'Due', 'Upcoming', 'Upcoming', 'Upcoming'], array_column($data['installments'], 'status'));
        $this->assertSame(12000, $data['summary']['outstanding']);
        $this->assertSame(2, $data['summary']['overdueCount']);
    }

    public function test_student_pays_a_month_and_the_admin_confirms_or_rejects_it(): void
    {
        $this->setPlan();

        $id = $this->pay('2026-02')->assertCreated()
            ->assertJsonPath('data.amount', 2000)
            ->assertJsonPath('data.dueDate', '2026-02-05')
            ->assertJsonPath('data.status', 'Pending Verification')
            ->json('data.id');
        $this->assertSame('FEE-0001', $id);
        $this->assertNotNull(FeePayment::find($id)->submitted_at);

        // Not twice while waiting; not for a month outside the schedule.
        $this->pay('2026-02')->assertStatus(409);
        $this->pay('2027-01')->assertStatus(422);

        $this->getJson('/api/dashboard/fee-payments?status=Pending%20Verification', $this->admin)
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.studentName', 'Bethlehem Worku');
        $this->get("/api/dashboard/fee-payments/{$id}/receipt", $this->admin)->assertOk();
        $this->get("/api/student/fees/{$id}/receipt", $this->student)->assertOk();

        $this->patchJson("/api/dashboard/fee-payments/{$id}/approve", [], $this->admin)->assertOk()->assertJsonPath('data.status', 'Confirmed');
        $student = Student::find('REG-2026-005');
        $this->assertSame('Overdue', $student->fee_status); // March is still unpaid and past due
        $this->assertEquals(10000, $student->balance);
        $this->pay('2026-02')->assertStatus(409);

        // Rejected → the student submits again.
        $march = $this->pay('2026-03')->json('data.id');
        $this->patchJson("/api/dashboard/fee-payments/{$march}/reject", ['reason' => 'Blurry'], $this->admin)
            ->assertOk()->assertJsonPath('data.rejectionReason', 'Blurry');
        $this->getJson('/api/student/fees', $this->student)->assertJsonPath('data.installments.1.status', 'Rejected')
            ->assertJsonPath('data.installments.1.canPay', true);
        $this->pay('2026-03')->assertCreated()->assertJsonPath('data.id', $march)->assertJsonPath('data.rejectionReason', null);

        $this->patchJson("/api/dashboard/fee-payments/{$march}/approve", [], $this->admin)->assertOk();
        $this->patchJson("/api/dashboard/fee-payments/{$march}/restore", [], $this->admin)->assertOk()->assertJsonPath('data.status', 'Pending Verification');
    }

    public function test_admin_lists_filter_by_program(): void
    {
        $this->setPlan();
        $this->setPlan('makeup-artistry', 3000, 3, 10);
        $this->pay('2026-02');

        $this->getJson('/api/dashboard/fee-payments?programId=hair-dressing', $this->admin)->assertJsonCount(1, 'data');
        $this->getJson('/api/dashboard/fee-payments?programId=makeup-artistry', $this->admin)->assertJsonCount(0, 'data');

        $rows = $this->getJson('/api/dashboard/fee-students?programId=makeup-artistry', $this->admin)->assertOk()->json('data');
        $this->assertNotEmpty($rows);
        foreach ($rows as $row) {
            $this->assertSame('makeup-artistry', $row['programId']);
            $this->assertSame(3000, $row['installments'][0]['amount']);
            $this->assertStringEndsWith('-10', $row['installments'][0]['dueDate']);
        }
    }

    public function test_only_students_use_the_student_endpoints_and_only_admins_review(): void
    {
        $this->setPlan();
        $this->getJson('/api/student/fees', $this->admin)->assertStatus(403);
        $id = $this->pay('2026-02')->json('data.id');
        $this->patchJson("/api/dashboard/fee-payments/{$id}/approve", [], $this->student)->assertStatus(403);
        $this->post('/api/student/fees', ['month' => '2026-04'], $this->student + ['Accept' => 'application/json'])
            ->assertStatus(400)->assertJsonValidationErrors(['receipt']);
    }
}
