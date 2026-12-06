<?php

namespace Tests\Feature;

use App\Models\Instructor;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InstructorTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_lists_instructors_with_student_counts(): void
    {
        $this->getJson('/api/dashboard/instructors', $this->bearer(User::find('usr-001')))
            ->assertOk()
            ->assertJsonCount(4, 'data')
            ->assertJsonPath('data.0.id', 'INS-101')
            ->assertJsonPath('data.0.subjects', ['Hair Dressing & Styling'])
            ->assertJsonPath('data.0.activeStudents', 2)
            ->assertJsonPath('data.2.subjects', ['Professional Makeup Artistry', 'Beauty Therapy & Skincare']);
    }

    public function test_shows_one_instructor(): void
    {
        $this->getJson('/api/dashboard/instructors/INS-103', $this->bearer(User::find('usr-002')))
            ->assertOk()
            ->assertJsonPath('data.name', 'Marta Assefa')
            ->assertJsonPath('data.rating', 5)
            ->assertJsonPath('data.activeStudents', 2);

        $this->getJson('/api/dashboard/instructors/INS-999', $this->bearer(User::find('usr-001')))->assertStatus(404);
    }

    public function test_requires_staff_role(): void
    {
        $this->getJson('/api/dashboard/instructors')->assertStatus(401);
        $this->getJson('/api/dashboard/instructors', $this->bearer(User::find('usr-003')))->assertStatus(403);
    }

    public function test_instructor_is_linked_to_its_user_account(): void
    {
        $this->assertSame('INS-101', User::find('usr-002')->instructor->id);
        $this->assertSame('usr-002', Instructor::find('INS-101')->user->id);
    }
}
