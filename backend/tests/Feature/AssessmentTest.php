<?php

namespace Tests\Feature;

use App\Models\Assessment;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AssessmentTest extends TestCase
{
    use RefreshDatabase;

    /** Selamawit (INS-101) teaches Hair Dressing & Styling: Abebe (001) and Bethlehem (005). */
    private array $instructor;

    private array $admin;

    /** Bethlehem Worku, REG-2026-005. */
    private array $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->instructor = $this->bearer(User::find('usr-002'));
        $this->admin = $this->bearer(User::find('usr-001'));
        $this->student = $this->bearer(User::find('usr-003'));
    }

    private function grade(array $scores, array $overrides = [], ?array $as = null)
    {
        return $this->postJson('/api/instructor/assessments', [
            'unit' => 'Bridal Updo Practical',
            'date' => '2026-12-06',
            'maxScore' => 50,
            'notes' => 'Clean sectioning.',
            'scores' => $scores,
            ...$overrides,
        ], $as ?? $this->instructor);
    }

    public function test_an_instructor_sees_and_grades_only_their_own_students(): void
    {
        $ids = collect($this->getJson('/api/instructor/students', $this->instructor)->assertOk()->json('data'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing(['REG-2026-001', 'REG-2026-005'], $ids);

        $this->grade([['studentId' => 'REG-2026-001', 'score' => 45], ['studentId' => 'REG-2026-005', 'score' => 38.5]])
            ->assertCreated()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.percent', 90)
            ->assertJsonPath('data.0.competency', 'Highly Competent')
            ->assertJsonPath('data.0.gradedBy', 'Selamawit Abera');

        // Not their student (Barbering).
        $this->grade([['studentId' => 'REG-2026-003', 'score' => 40]])->assertStatus(400)
            ->assertJsonPath('errors', ['scores.0.studentId' => ['You can only grade your own students.']]);
        $this->assertSame(0, Assessment::where('student_id', 'REG-2026-003')->count());
    }

    public function test_a_score_cannot_be_higher_than_the_max_score(): void
    {
        $this->grade([['studentId' => 'REG-2026-001', 'score' => 50]])->assertCreated(); // equal is fine
        $this->grade([['studentId' => 'REG-2026-001', 'score' => 50.5]])->assertStatus(400)
            ->assertJsonPath('errors', ['scores.0.score' => ['The score cannot be higher than the max score (50).']]);
        $this->grade([['studentId' => 'REG-2026-001', 'score' => -1]])->assertStatus(400);
        $this->grade([['studentId' => 'REG-2026-001', 'score' => 10]], ['maxScore' => 201])->assertStatus(400);
        $this->grade([['studentId' => 'REG-2026-001', 'score' => 10]], ['unit' => ''])->assertStatus(400);

        $id = Assessment::first()->id;
        $this->patchJson("/api/instructor/assessments/{$id}", ['maxScore' => 40], $this->instructor)->assertStatus(400)
            ->assertJsonPath('errors.score.0', 'The score cannot be higher than the max score (40).');
        $this->patchJson("/api/instructor/assessments/{$id}", ['maxScore' => 40, 'score' => 40], $this->instructor)->assertOk()
            ->assertJsonPath('data.percent', 100);
    }

    public function test_the_student_sees_their_own_assessments_and_competency(): void
    {
        $this->grade([['studentId' => 'REG-2026-005', 'score' => 35], ['studentId' => 'REG-2026-001', 'score' => 50]]);
        $this->grade([['studentId' => 'REG-2026-005', 'score' => 100]], ['unit' => 'Final Practical', 'maxScore' => 100, 'date' => '2026-12-07']);

        $res = $this->getJson('/api/student/assessments', $this->student)->assertOk()
            ->assertJsonCount(2, 'data') // only their own
            ->assertJsonPath('data.0.unit', 'Final Practical') // newest first
            ->assertJsonPath('data.1.score', 35)
            ->assertJsonPath('data.1.maxScore', 50)
            ->assertJsonPath('data.1.notes', 'Clean sectioning.')
            ->assertJsonPath('summary.count', 2);
        // (70% + 100%) / 2 = 85% → Competent
        $res->assertJsonPath('summary.average', 85)->assertJsonPath('summary.competency', 'Competent');
        $this->assertSame('Competent', Student::find('REG-2026-005')->competency);

        // Changes show to the student right away.
        $id = $res->json('data.1.id');
        $this->patchJson("/api/instructor/assessments/{$id}", ['score' => 50, 'notes' => 'Retake: excellent.'], $this->instructor)->assertOk();
        $this->getJson('/api/student/assessments', $this->student)
            ->assertJsonPath('data.1.score', 50)->assertJsonPath('data.1.notes', 'Retake: excellent.')
            ->assertJsonPath('summary.average', 100)->assertJsonPath('summary.competency', 'Highly Competent');

        $this->deleteJson("/api/instructor/assessments/{$id}", [], $this->instructor)->assertOk();
        $this->getJson('/api/student/assessments', $this->student)->assertJsonCount(1, 'data');
    }

    public function test_instructors_cannot_change_other_instructors_students_and_students_cannot_grade(): void
    {
        $this->grade([['studentId' => 'REG-2026-003', 'score' => 40]], [], $this->admin)->assertCreated(); // admin: anyone
        $id = Assessment::where('student_id', 'REG-2026-003')->value('id');

        $this->patchJson("/api/instructor/assessments/{$id}", ['score' => 1], $this->instructor)->assertStatus(403);
        $this->deleteJson("/api/instructor/assessments/{$id}", [], $this->instructor)->assertStatus(403);
        $this->assertSame(1, Assessment::whereKey($id)->count());

        $this->grade([['studentId' => 'REG-2026-005', 'score' => 50]], [], $this->student)->assertStatus(403);
        $this->getJson('/api/instructor/assessments', $this->student)->assertStatus(403);
        $this->getJson('/api/student/assessments', $this->instructor)->assertStatus(403);
        $this->getJson('/api/student/assessments')->assertStatus(401);

        $listed = collect($this->getJson('/api/instructor/assessments', $this->instructor)->json('data'))->pluck('studentId')->unique()->all();
        $this->assertNotContains('REG-2026-003', $listed);
    }
}
