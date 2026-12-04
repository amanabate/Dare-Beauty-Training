<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AttendanceRecordResource;
use App\Models\AttendanceRecord;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AttendanceController extends Controller
{
    /** GET /api/dashboard/attendance?studentId=&date= */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'studentId' => ['sometimes', 'string', 'max:20'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $user = $request->user();
        $studentId = $filters['studentId'] ?? null;

        // Students may only see their own records.
        if ($user->hasRole(User::ROLE_STUDENT)) {
            $ownId = $user->student?->id;
            if (! $ownId || ($studentId && $studentId !== $ownId)) {
                return response()->json(['error' => 'You do not have permission to perform this action.'], 403);
            }
            $studentId = $ownId;
        }

        $records = AttendanceRecord::query()
            ->when($studentId, fn ($q, $v) => $q->where('student_id', $v))
            ->when($filters['date'] ?? null, fn ($q, $v) => $q->whereDate('date', $v))
            ->orderByDesc('date')
            ->orderBy('student_id')
            ->get();

        return response()->json([
            'studentId' => $studentId,
            'date' => $filters['date'] ?? null,
            'data' => AttendanceRecordResource::collection($records)->resolve($request),
        ]);
    }

    /**
     * POST /api/dashboard/attendance
     * Body: { studentId, date, status: Present|Absent|Late, sessionId?, instructorId? }
     * Re-marking the same student/date/session updates the existing record.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'studentId' => ['required', 'string', 'exists:students,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'status' => ['required', Rule::in(['Present', 'Absent', 'Late'])],
            'sessionId' => ['nullable', 'string', 'max:50'],
            'instructorId' => ['nullable', 'string', 'exists:instructors,id'],
        ]);

        $instructorId = $data['instructorId'] ?? $request->user()->instructor?->id;

        $record = AttendanceRecord::updateOrCreate(
            [
                'student_id' => $data['studentId'],
                'date' => $data['date'],
                'session_id' => $data['sessionId'] ?? '',
            ],
            ['status' => $data['status'], 'instructor_id' => $instructorId],
        );

        return response()->json([
            'message' => 'Attendance recorded.',
            'data' => (new AttendanceRecordResource($record))->resolve($request),
        ], $record->wasRecentlyCreated ? 201 : 200);
    }
}
