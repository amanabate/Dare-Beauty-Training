<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\AttendanceRecord;
use App\Models\AttendanceSetting;
use App\Models\Student;
use App\Models\User;
use App\Services\AttendanceMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The attendance Activity Matrix, filled from real attendance records. A student's QR check-in
 * shows on it straight away; admins and instructors can also mark or correct a day.
 */
class AttendanceMatrixController extends Controller
{
    /**
     * GET /api/attendance/matrix?year=2026
     * Admin: every student. Instructor: their students. Student: only themselves.
     */
    public function index(Request $request): JsonResponse
    {
        $settings = AttendanceSetting::current();
        $today = $settings->localNow();
        $data = $request->validate(['year' => ['sometimes', 'integer', 'min:2000', 'max:2100']]);
        $year = (int) ($data['year'] ?? $today->year);

        $user = $request->user();
        $query = $user->role === User::ROLE_STUDENT
            ? Student::query()->where('user_id', $user->id)
            : Student::visibleTo($user);
        $students = $query->orderBy('name')->get();

        $cells = AttendanceMatrix::cells($students->pluck('id'), "{$year}-01-01", "{$year}-12-31");
        $trackingFrom = AttendanceMatrix::trackingFrom();
        $shifts = Application::whereIn('student_id', $students->pluck('id'))
            ->latest('created_at')->get(['student_id', 'preferred_shift'])
            ->unique('student_id')->pluck('preferred_shift', 'student_id');

        return response()->json([
            'year' => $year,
            'today' => $today->toDateString(),
            'timezone' => $settings->timezone ?: 'Africa/Addis_Ababa',
            'trackingFrom' => $trackingFrom,
            'classDays' => AttendanceMatrix::classDays($settings),
            'checkIn' => [
                'opens' => $settings->check_in_opens,
                'closes' => $settings->check_in_closes,
                'lateAfter' => $settings->late_after,
            ],
            'canMark' => $user->role !== User::ROLE_STUDENT,
            'students' => $students->map(fn (Student $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'program' => $s->course,
                'status' => $s->status,
                'shift' => $shifts[$s->id] ?? null,
                'regDate' => $s->reg_date?->toDateString(),
                'totals' => AttendanceMatrix::totals($s, $settings, $trackingFrom),
                'records' => (object) ($cells[$s->id] ?? []),
            ])->values(),
        ]);
    }

    /**
     * POST /api/attendance/matrix/mark — { studentId, date, status: present|late|absent|clear }
     * Sets (or clears) one student's attendance for a day. Only for the staff member's own students.
     */
    public function mark(Request $request): JsonResponse
    {
        $settings = AttendanceSetting::current();
        $today = $settings->localNow()->toDateString();
        $data = $request->validate([
            'studentId' => ['required', 'string'],
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.$today],
            'status' => ['required', Rule::in(['present', 'late', 'absent', 'clear'])],
        ], ['date.before_or_equal' => 'Attendance cannot be marked for a day that has not come yet.']);

        $user = $request->user();
        $student = Student::visibleTo($user)->find($data['studentId']);
        if (! $student) {
            return response()->json(['error' => 'You can only mark attendance for your own students.'], 403);
        }

        $existing = AttendanceRecord::where('student_id', $student->id)
            ->whereDate('date', $data['date'])->where('session_id', '')->first();

        if ($data['status'] === 'clear') {
            $existing?->delete();
            $message = 'Attendance cleared.';
        } else {
            $values = [
                'status' => ucfirst($data['status']),
                'instructor_id' => $user->instructor?->id ?? $existing?->instructor_id,
            ];
            // A QR check-in keeps its check-in time; a staff change turns it into a manual mark.
            if ($existing) {
                $existing->update($values + ['method' => $existing->status === $values['status'] ? $existing->method : 'manual']);
            } else {
                AttendanceRecord::create($values + [
                    'student_id' => $student->id,
                    'date' => $data['date'],
                    'session_id' => '',
                    'method' => 'manual',
                ]);
            }
            $message = 'Attendance saved.';
        }

        $student->refresh();
        $cell = AttendanceMatrix::cells(collect([$student->id]), $data['date'], $data['date'])[$student->id][$data['date']] ?? null;

        return response()->json([
            'message' => $message,
            'data' => [
                'studentId' => $student->id,
                'date' => $data['date'],
                'record' => $cell,
                'totals' => AttendanceMatrix::totals($student, $settings),
                'attendance' => $student->attendance,
            ],
        ]);
    }
}
