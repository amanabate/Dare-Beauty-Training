<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\StudentResource;
use App\Models\Application;
use App\Models\Instructor;
use App\Models\Program;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class StudentController extends Controller
{
    /**
     * GET /api/student/me — the signed-in student's own record, for their dashboard: who they
     * are, their program, instructor (their own, else the program's lead) and chosen shift.
     */
    public function mine(Request $request): JsonResponse
    {
        $student = Student::with(['program', 'instructor'])->where('user_id', $request->user()->id)->first();
        if (! $student) {
            return response()->json(['error' => 'Your account is not linked to a student record yet. Please contact the office.'], 404);
        }

        $program = $student->program;
        $instructor = $student->instructor
            ?? ($program?->instructor ? Instructor::where('name', $program->instructor)->first() : null);
        $application = Application::where('student_id', $student->id)->latest('created_at')->first();

        return response()->json(['data' => [
            ...(new StudentResource($student))->resolve($request),
            'program' => $program ? [
                'id' => $program->id,
                'name' => $program->name,
                'amharicName' => $program->amharic_name,
                'duration' => $program->duration,
            ] : null,
            'instructorName' => $instructor?->name ?? $program?->instructor,
            'instructorPhone' => $instructor?->phone,
            'shift' => $application?->preferred_shift,
            'applicationId' => $application?->id,
        ]]);
    }

    /** Request key → column. */
    private const FIELDS = [
        'name' => 'name',
        'gender' => 'gender',
        'course' => 'course',
        'duration' => 'duration',
        'status' => 'status',
        'phone' => 'phone',
        'email' => 'email',
        'attendance' => 'attendance',
        'feeStatus' => 'fee_status',
        'balance' => 'balance',
        'competency' => 'competency',
        'regDate' => 'reg_date',
        'userId' => 'user_id',
        'instructorId' => 'instructor_id',
    ];

    /** GET /api/dashboard/students */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'max:30'],
            'course' => ['sometimes', 'string', 'max:255'],
            'search' => ['sometimes', 'string', 'max:255'],
        ]);

        $students = Student::query()
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($filters['course'] ?? null, fn ($q, $v) => $q->where('course', $v))
            ->when($filters['search'] ?? null, fn ($q, $v) => $q->where(fn ($q) => $q
                ->where('name', 'like', "%{$v}%")
                ->orWhere('id', 'like', "%{$v}%")
                ->orWhere('email', 'like', "%{$v}%")))
            ->orderBy('id')
            ->get();

        return response()->json(['data' => StudentResource::collection($students)->resolve($request)]);
    }

    /** GET /api/dashboard/students/{id} */
    public function show(Request $request, Student $student): JsonResponse
    {
        return response()->json(['data' => (new StudentResource($student->load('instructor')))->resolve($request)]);
    }

    /** POST /api/dashboard/students */
    public function store(Request $request): JsonResponse
    {
        $data = $this->toColumns($request->validate($this->rules()));
        $data['reg_date'] ??= now()->toDateString();

        $student = DB::transaction(fn () => Student::create($data));

        return response()->json([
            'data' => (new StudentResource($student->refresh()))->resolve($request),
            'message' => 'Student created.',
        ], 201);
    }

    /** PATCH /api/dashboard/students/{id} */
    public function update(Request $request, Student $student): JsonResponse
    {
        $student->update($this->toColumns($request->validate($this->rules($student))));

        return response()->json([
            'data' => (new StudentResource($student->refresh()))->resolve($request),
            'message' => 'Student updated.',
        ]);
    }

    /** DELETE /api/dashboard/students/{id} */
    public function destroy(Student $student): JsonResponse
    {
        $student->delete();

        return response()->json(['id' => $student->id, 'message' => 'Student deleted.']);
    }

    private function rules(?Student $student = null): array
    {
        $required = $student ? 'sometimes' : 'required';

        return [
            'name' => [$required, 'string', 'max:255'],
            'gender' => ['nullable', Rule::in(['Female', 'Male', 'Other'])],
            'course' => [$required, 'string', 'max:255', function (string $attribute, mixed $value, \Closure $fail) {
                if (! Program::matchCourse((string) $value)) {
                    $fail('Choose one of the programs.');
                }
            }],
            'duration' => [$required, 'string', 'max:30'],
            'status' => ['sometimes', Rule::in(['Active', 'Graduated', 'At Risk', 'Suspended', 'Withdrawn'])],
            'phone' => ['nullable', 'string', 'max:40', function (string $attribute, mixed $value, \Closure $fail) {
                if (! User::isEthiopianPhone((string) $value)) {
                    $fail('Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).');
                }
            }],
            'email' => ['nullable', 'email', 'max:255', Rule::unique('students', 'email')->ignore($student?->id)],
            'attendance' => ['sometimes', 'integer', 'between:0,100'],
            'feeStatus' => ['sometimes', Rule::in(['Paid', 'Pending', 'Partial', 'Overdue'])],
            'balance' => ['sometimes', 'numeric', 'min:0', 'max:99999999'],
            'competency' => ['nullable', 'string', 'max:50'],
            'regDate' => ['sometimes', 'date_format:Y-m-d'],
            'userId' => ['nullable', 'string', 'exists:users,id', Rule::unique('students', 'user_id')->ignore($student?->id)],
            'instructorId' => ['nullable', 'string', 'exists:instructors,id'],
        ];
    }

    private function toColumns(array $validated): array
    {
        $columns = [];
        foreach ($validated as $key => $value) {
            $columns[self::FIELDS[$key]] = $value;
        }

        return $columns;
    }
}
