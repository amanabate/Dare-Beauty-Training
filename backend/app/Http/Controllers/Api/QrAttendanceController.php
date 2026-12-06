<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AttendanceRecordResource;
use App\Models\AttendanceCheckIn;
use App\Models\AttendanceQrCode;
use App\Models\AttendanceRecord;
use App\Models\AttendanceSetting;
use App\Models\Student;
use App\Services\QrCheckIn;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

/**
 * Institute-wide QR attendance: the admin manages the ONE QR code and the institute's GPS
 * settings; students check in by scanning it with their own phone, whose location is verified.
 * Accepted check-ins are written to the existing attendance_records table.
 */
class QrAttendanceController extends Controller
{
    // ── Admin ────────────────────────────────────────────────────────────────────

    /** GET /api/dashboard/attendance-qr — the active code (with its token), settings, recent codes, today's totals. */
    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->state()]);
    }

    /** POST /api/dashboard/attendance-qr — generate, or regenerate (the previous code stops working at once). */
    public function generate(Request $request): JsonResponse
    {
        $hadActive = (bool) AttendanceQrCode::active();
        AttendanceQrCode::generate($request->user()->id);

        return response()->json([
            'message' => $hadActive ? 'New QR code generated. The previous code no longer works.' : 'QR code generated.',
            'data' => $this->state(),
        ], 201);
    }

    /** POST /api/dashboard/attendance-qr/deactivate — switch QR check-in off until a new code is generated. */
    public function deactivate(Request $request): JsonResponse
    {
        $qr = AttendanceQrCode::active();
        if (! $qr) {
            return response()->json(['error' => 'There is no active QR code.'], 404);
        }
        $qr->update([
            'status' => AttendanceQrCode::DEACTIVATED,
            'active_slot' => null,
            'deactivated_by' => $request->user()->id,
            'deactivated_at' => now(),
        ]);

        return response()->json(['message' => 'QR code deactivated. Students cannot check in until you generate a new one.', 'data' => $this->state()]);
    }

    /** PUT /api/dashboard/attendance-settings — the institute's GPS point, radius, accuracy, freshness and hours. */
    public function updateSettings(Request $request): JsonResponse
    {
        $time = ['required', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'];
        $data = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'radiusM' => ['required', 'integer', 'min:20', 'max:5000'],
            'maxAccuracyM' => ['required', 'integer', 'min:5', 'max:500'],
            'maxLocationAgeS' => ['required', 'integer', 'min:10', 'max:600'],
            'timezone' => ['sometimes', 'string', Rule::in(timezone_identifiers_list())],
            'checkInOpens' => $time,
            'checkInCloses' => $time,
            'lateAfter' => ['nullable', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'checkInDays' => ['required', 'array', 'min:1'],
            'checkInDays.*' => ['integer', 'between:1,7', 'distinct'],
        ], [
            'radiusM.min' => 'Use a radius of at least 20 m; GPS is rarely more precise than that.',
            'checkInOpens.regex' => 'Use a time like 06:30.',
            'checkInCloses.regex' => 'Use a time like 18:00.',
            'lateAfter.regex' => 'Use a time like 08:45.',
        ]);
        if ($data['checkInOpens'] >= $data['checkInCloses']) {
            return response()->json(['error' => 'Check-in must open before it closes.'], 422);
        }
        if ((float) $data['latitude'] == 0.0 && (float) $data['longitude'] == 0.0) {
            return response()->json(['error' => "Set the institute's real location (0, 0 is in the ocean)."], 422);
        }

        $days = array_values(array_unique(array_map('intval', $data['checkInDays'])));
        sort($days);
        AttendanceSetting::current()->update([
            'latitude' => $data['latitude'],
            'longitude' => $data['longitude'],
            'radius_m' => $data['radiusM'],
            'max_accuracy_m' => $data['maxAccuracyM'],
            'max_location_age_s' => $data['maxLocationAgeS'],
            'timezone' => $data['timezone'] ?? AttendanceSetting::current()->timezone,
            'check_in_opens' => $data['checkInOpens'],
            'check_in_closes' => $data['checkInCloses'],
            'late_after' => $data['lateAfter'] ?? null,
            'check_in_days' => $days,
            'updated_by' => $request->user()->id,
        ]);

        return response()->json(['message' => 'Attendance location and rules saved.', 'data' => $this->state()]);
    }

    /** GET /api/dashboard/attendance-check-ins?date=YYYY-MM-DD&result=accepted|rejected — the audit log. */
    public function checkIns(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'result' => ['sometimes', Rule::in(['accepted', 'rejected'])],
            'studentId' => ['sometimes', 'string', 'max:20'],
        ]);
        $tz = AttendanceSetting::current()->timezone;

        $rows = AttendanceCheckIn::with('student')
            ->when($filters['date'] ?? null, function ($q, $date) use ($tz) {
                $from = Carbon::parse($date, $tz)->startOfDay()->utc();
                $q->whereBetween('created_at', [$from, $from->copy()->addDay()]);
            })
            ->when($filters['result'] ?? null, fn ($q, $v) => $q->where('result', $v))
            ->when($filters['studentId'] ?? null, fn ($q, $v) => $q->where('student_id', $v))
            ->latest('id')->limit(300)->get();

        return response()->json(['data' => $rows->map->toApi()->values()]);
    }

    // ── Student ──────────────────────────────────────────────────────────────────

    /** GET /api/student/attendance/today — whether the student has checked in today and whether check-in is open. */
    public function today(Request $request): JsonResponse
    {
        $settings = AttendanceSetting::current();
        $now = $settings->localNow();
        $student = Student::where('user_id', $request->user()->id)->first();
        $record = $student
            ? AttendanceRecord::where('student_id', $student->id)->whereDate('date', $now->toDateString())->where('session_id', '')->first()
            : null;

        return response()->json(['data' => [
            'date' => $now->toDateString(),
            'linked' => (bool) $student,
            'record' => $record ? (new AttendanceRecordResource($record))->resolve($request) : null,
            'open' => ($closedReason = $this->closedReason($settings, $now)) === null,
            // Why check-in is closed, so the student is told the real reason.
            'closedReason' => $closedReason,
            'hours' => app(QrCheckIn::class)->openingText($settings),
            'maxAccuracyM' => $settings->max_accuracy_m,
            'maxLocationAgeS' => $settings->max_location_age_s,
        ]]);
    }

    /**
     * POST /api/student/attendance/check-in — { qr, latitude, longitude, accuracy, locationTimestamp (ms) }.
     * Everything is verified here; the phone's word is never taken for granted.
     */
    public function checkIn(Request $request, QrCheckIn $service): JsonResponse
    {
        $input = $request->validate([
            'qr' => ['required', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric'],
            'longitude' => ['nullable', 'numeric'],
            'accuracy' => ['nullable', 'numeric'],
            'locationTimestamp' => ['nullable', 'numeric'],
        ], ['qr.required' => 'Scan the attendance QR code first.']);

        $result = $service->attempt($request->user(), $input, $request);

        return response()->json($result['ok']
            ? [
                'message' => $result['message'],
                'data' => [
                    ...(new AttendanceRecordResource($result['record']))->resolve($request),
                    'distanceM' => round((float) $result['checkIn']->distance_m, 1),
                ],
            ]
            : ['error' => $result['message'], 'reason' => $result['reason']],
            $result['status']);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────────

    /** null when check-in is open; otherwise not_configured | no_qr | outside_hours. */
    private function closedReason(AttendanceSetting $settings, Carbon $now): ?string
    {
        return match (true) {
            ! $settings->isConfigured() => 'not_configured',
            ! AttendanceQrCode::active() => 'no_qr',
            ! $settings->isOpenAt($now) => 'outside_hours',
            default => null,
        };
    }

    private function state(): array
    {
        $settings = AttendanceSetting::current();
        $active = AttendanceQrCode::active();
        $todayStart = $settings->localNow()->startOfDay()->utc();
        $today = AttendanceCheckIn::where('created_at', '>=', $todayStart)
            ->selectRaw('result, count(*) as n')->groupBy('result')->pluck('n', 'result');

        return [
            'settings' => $settings->toApi(),
            'active' => $active ? [
                'id' => $active->id,
                'token' => $active->token,
                'createdAt' => $active->created_at?->toIso8601String(),
                'createdBy' => $active->creator?->full_name,
            ] : null,
            'history' => AttendanceQrCode::with('creator')->withCount(['checkIns as accepted_count' => fn ($q) => $q->where('result', 'accepted')])
                ->latest('id')->limit(10)->get()->map(fn (AttendanceQrCode $q) => [
                    'id' => $q->id,
                    'status' => $q->status,
                    'createdAt' => $q->created_at?->toIso8601String(),
                    'createdBy' => $q->creator?->full_name,
                    'deactivatedAt' => $q->deactivated_at?->toIso8601String(),
                    'acceptedCount' => (int) $q->accepted_count,
                ])->values(),
            'today' => [
                'accepted' => (int) ($today['accepted'] ?? 0),
                'rejected' => (int) ($today['rejected'] ?? 0),
            ],
        ];
    }
}
