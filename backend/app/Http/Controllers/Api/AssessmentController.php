<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\StudentResource;
use App\Models\Application;
use App\Models\Assessment;
use App\Models\Instructor;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Practical assessments. Instructors grade the students they teach (assigned to them, or in a
 * program they teach); admins can grade anyone. Students read their own results.
 */
class AssessmentController extends Controller
{
    /** GET /api/instructor/students — the students this instructor grades. */
    public function roster(Request $request): JsonResponse
    {
        $students = $this->rosterQuery($request->user())->orderBy('name')->get();
        $shifts = Application::whereIn('student_id', $students->pluck('id'))
            ->latest('created_at')->get(['student_id', 'preferred_shift'])
            ->unique('student_id')->pluck('preferred_shift', 'student_id');

        return response()->json(['data' => $students->map(fn (Student $s) => [
            ...(new StudentResource($s))->resolve($request),
            'shift' => $shifts[$s->id] ?? null,
            'average' => Assessment::averageFor($s->id),
        ])->values()]);
    }

    /** GET /api/instructor/assessments — assessments of those students, newest first. */
    public function index(Request $request): JsonResponse
    {
        $ids = $this->rosterQuery($request->user())->pluck('id');
        $rows = Assessment::whereIn('student_id', $ids)->orderByDesc('date')->orderByDesc('id')->get();

        return response()->json(['data' => $rows->map->toApi()->values()]);
    }

    /**
     * POST /api/instructor/assessments — one unit for one or many students:
     * { unit, date, maxScore, notes?, scores: [{ studentId, score }] }
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'unit' => ['required', 'string', 'max:150'],
            'date' => ['required', 'date_format:Y-m-d'],
            'maxScore' => ['required', 'integer', 'min:1', 'max:'.Assessment::MAX_SCORE_LIMIT],
            'notes' => ['nullable', 'string', 'max:2000'],
            'scores' => ['required', 'array', 'min:1', 'max:500'],
            'scores.*.studentId' => ['required', 'string', 'distinct'],
            'scores.*.score' => ['required', 'numeric', 'min:0'],
        ], $this->messages());

        $user = $request->user();
        $allowed = $this->rosterQuery($user)->whereIn('id', array_column($data['scores'], 'studentId'))->pluck('id')->all();
        $errors = [];
        foreach ($data['scores'] as $i => $row) {
            if (! in_array($row['studentId'], $allowed, true)) {
                $errors["scores.{$i}.studentId"] = ['You can only grade your own students.'];
            }
            if ((float) $row['score'] > $data['maxScore']) {
                $errors["scores.{$i}.score"] = ["The score cannot be higher than the max score ({$data['maxScore']})."];
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        $instructorId = Instructor::where('user_id', $user->id)->value('id');
        $created = DB::transaction(fn () => collect($data['scores'])->map(fn ($row) => Assessment::create([
            'student_id' => $row['studentId'],
            'instructor_id' => $instructorId,
            'graded_by' => $user->id,
            'graded_by_name' => $user->full_name,
            'unit' => trim($data['unit']),
            'date' => $data['date'],
            'score' => round((float) $row['score'], 1),
            'max_score' => $data['maxScore'],
            'notes' => $data['notes'] ?? null,
        ])));

        return response()->json([
            'message' => $created->count() === 1 ? 'Assessment saved.' : "{$created->count()} assessments saved.",
            'data' => $created->map->toApi()->values(),
        ], 201);
    }

    /** PATCH /api/instructor/assessments/{assessment} */
    public function update(Request $request, Assessment $assessment): JsonResponse
    {
        $this->authorizeFor($request->user(), $assessment);
        $data = $request->validate([
            'unit' => ['sometimes', 'string', 'max:150'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'maxScore' => ['sometimes', 'integer', 'min:1', 'max:'.Assessment::MAX_SCORE_LIMIT],
            'score' => ['sometimes', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ], $this->messages());

        $max = $data['maxScore'] ?? $assessment->max_score;
        $score = isset($data['score']) ? round((float) $data['score'], 1) : $assessment->score;
        if ($score > $max) {
            throw ValidationException::withMessages(['score' => ["The score cannot be higher than the max score ({$max})."]]);
        }

        $assessment->update(array_filter([
            'unit' => isset($data['unit']) ? trim($data['unit']) : null,
            'date' => $data['date'] ?? null,
            'max_score' => $max,
            'score' => $score,
        ], fn ($v) => $v !== null) + (array_key_exists('notes', $data) ? ['notes' => $data['notes']] : []));

        return response()->json(['message' => 'Assessment updated.', 'data' => $assessment->refresh()->toApi()]);
    }

    /** DELETE /api/instructor/assessments/{assessment} */
    public function destroy(Request $request, Assessment $assessment): JsonResponse
    {
        $this->authorizeFor($request->user(), $assessment);
        $assessment->delete();

        return response()->json(['id' => (string) $assessment->id, 'message' => 'Assessment deleted.']);
    }

    /** GET /api/student/assessments — the signed-in student's own results. */
    public function mine(Request $request): JsonResponse
    {
        $student = Student::where('user_id', $request->user()->id)->first();
        if (! $student) {
            return response()->json(['error' => 'Your account is not linked to a student record yet. Please contact the office.'], 404);
        }
        $rows = Assessment::where('student_id', $student->id)->orderByDesc('date')->orderByDesc('id')->get();
        $avg = Assessment::averageFor($student->id);

        return response()->json([
            'data' => $rows->map->toApi()->values(),
            'summary' => [
                'count' => $rows->count(),
                'average' => $avg,
                'competency' => $avg === null ? null : Assessment::competencyFor($avg),
            ],
        ]);
    }

    /** Students this user may grade: an admin, everyone; an instructor, their own students. */
    private function rosterQuery(User $user): Builder
    {
        return Student::visibleTo($user);
    }

    private function authorizeFor(User $user, Assessment $assessment): void
    {
        if (! $this->rosterQuery($user)->whereKey($assessment->student_id)->exists()) {
            abort(response()->json(['error' => 'You can only change assessments of your own students.'], 403));
        }
    }

    private function messages(): array
    {
        return [
            'unit.required' => 'Write the unit or module.',
            'scores.required' => 'Enter at least one score.',
            'scores.min' => 'Enter at least one score.',
            'maxScore.max' => 'The max score can be at most '.Assessment::MAX_SCORE_LIMIT.'.',
        ];
    }
}
