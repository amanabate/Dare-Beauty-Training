<?php

namespace App\Services;

use App\Models\AttendanceCheckIn;
use App\Models\AttendanceQrCode;
use App\Models\AttendanceRecord;
use App\Models\AttendanceSetting;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Verifies one student's QR check-in and records attendance only if every check passes:
 *
 *  1. identity    — a student account linked to a student record;
 *  2. eligibility — the student is enrolled (not graduated, suspended or withdrawn);
 *  3. QR code     — it is the institute's current code (not an old, replaced or switched-off one);
 *  4. setup/time  — the admin set the institute's location, and check-in is open now;
 *  5. location    — present, plausible, accurate enough, fresh, no impossible jump since the
 *                   student's last reading, and within the allowed radius of the institute;
 *  6. duplicates  — no attendance for this student today yet.
 *
 * Every attempt is written to attendance_check_ins (the audit log), accepted or not.
 */
class QrCheckIn
{
    /** Readings further in the future than this (phone clock ahead) are refused. */
    private const MAX_CLOCK_SKEW_S = 30;

    /** Moving faster than this between two readings is treated as a faked location (~180 km/h). */
    private const MAX_PLAUSIBLE_SPEED_MPS = 50;

    /** Earlier readings within this window are compared for impossible travel. */
    private const TRAVEL_CHECK_WINDOW_S = 1800;

    /**
     * @param  array{qr?: mixed, latitude?: mixed, longitude?: mixed, accuracy?: mixed, locationTimestamp?: mixed}  $input
     * @return array{ok: bool, status: int, reason: string, message: string, record: ?AttendanceRecord, checkIn: AttendanceCheckIn}
     */
    public function attempt(User $user, array $input, Request $request): array
    {
        $settings = AttendanceSetting::current();
        $now = $settings->localNow();
        $student = Student::where('user_id', $user->id)->first();

        $lat = is_numeric($input['latitude'] ?? null) ? (float) $input['latitude'] : null;
        $lng = is_numeric($input['longitude'] ?? null) ? (float) $input['longitude'] : null;
        $accuracy = is_numeric($input['accuracy'] ?? null) ? (float) $input['accuracy'] : null;
        $locationAt = is_numeric($input['locationTimestamp'] ?? null)
            ? Carbon::createFromTimestampMs((int) $input['locationTimestamp'])
            : null;

        $log = [
            'user_id' => $user->id,
            'student_id' => $student?->id,
            'latitude' => $lat !== null && abs($lat) <= 90 ? $lat : null,
            'longitude' => $lng !== null && abs($lng) <= 180 ? $lng : null,
            'accuracy_m' => $accuracy,
            'location_at' => $locationAt,
            'ip' => $request->ip(),
            'user_agent' => mb_substr((string) $request->userAgent(), 0, 255),
        ];
        $reject = function (int $status, string $reason, string $message, array $extra = []) use (&$log) {
            $checkIn = AttendanceCheckIn::create([...$log, ...$extra, 'result' => 'rejected', 'reason' => $reason, 'message' => $message]);

            return ['ok' => false, 'status' => $status, 'reason' => $reason, 'message' => $message, 'record' => null, 'checkIn' => $checkIn];
        };

        // 1–2. Who is checking in
        if (! $student) {
            return $reject(403, 'not_linked', 'Your account is not linked to a student record yet. Please contact the office.');
        }
        if (! in_array($student->status, ['Active', 'At Risk'], true)) {
            return $reject(403, 'not_eligible', "Attendance is only for enrolled students. Your status is {$student->status}.");
        }

        // 3. Which code was scanned
        $qr = AttendanceQrCode::findByScan((string) ($input['qr'] ?? ''));
        if (! $qr) {
            return $reject(422, 'qr_invalid', 'This is not the Dare Beauty Institute attendance QR code.');
        }
        $log['qr_code_id'] = $qr->id;
        if ($qr->status === AttendanceQrCode::REPLACED) {
            return $reject(422, 'qr_replaced', 'This QR code has been replaced. Scan the current code displayed at the institute.');
        }
        if ($qr->status !== AttendanceQrCode::ACTIVE) {
            return $reject(422, 'qr_inactive', 'QR check-in is switched off right now. Please ask the office.');
        }

        // 4. Setup and opening hours
        if (! $settings->isConfigured()) {
            return $reject(409, 'not_configured', "The institute's location is not set up yet. Please ask the office.");
        }
        if (! $settings->isOpenAt($now)) {
            return $reject(422, 'outside_hours', "Check-in is open {$this->openingText($settings)}.");
        }

        // 5. Location
        if ($lat === null || $lng === null || $accuracy === null || ! $locationAt) {
            return $reject(422, 'location_missing', 'Your location could not be read. Allow location access and try again.');
        }
        if (abs($lat) > 90 || abs($lng) > 180 || ($lat == 0.0 && $lng == 0.0) || $accuracy <= 0) {
            return $reject(422, 'location_suspicious', 'Your location reading looks invalid. Turn on GPS (precise location) and try again.');
        }
        if ($accuracy > $settings->max_accuracy_m) {
            return $reject(422, 'location_inaccurate', sprintf(
                'Your location is not accurate enough (±%d m, at most ±%d m allowed). Turn on GPS / precise location, step near a window and try again.',
                (int) round($accuracy), $settings->max_accuracy_m,
            ));
        }
        $age = now()->getTimestamp() - $locationAt->getTimestamp();
        if ($age < -self::MAX_CLOCK_SKEW_S) {
            return $reject(422, 'location_suspicious', "Your phone's clock or location time looks wrong. Set the time automatically and try again.");
        }
        if ($age > $settings->max_location_age_s) {
            return $reject(422, 'location_stale', 'Your location reading is too old. Try again to get a fresh reading.');
        }
        if ($this->impossibleTravel($user->id, $lat, $lng, $locationAt)) {
            return $reject(422, 'location_suspicious', 'Your location changed impossibly fast since your last attempt. Turn off any location-changing apps and try again.');
        }
        $distance = self::distanceM($lat, $lng, $settings->latitude, $settings->longitude);
        $log['distance_m'] = $distance;
        if ($distance > $settings->radius_m) {
            return $reject(422, 'out_of_range', sprintf(
                'You are about %s from the institute. Check-in only works within %d m of Dare Beauty Institute.',
                $distance >= 1000 ? round($distance / 1000, 1).' km' : (int) round($distance).' m',
                $settings->radius_m,
            ));
        }

        // 6. Once a day; the unique key on attendance_records also stops two requests racing.
        $date = $now->toDateString();
        try {
            $record = DB::transaction(function () use ($student, $date, $now, $settings) {
                $existing = AttendanceRecord::where('student_id', $student->id)->whereDate('date', $date)->where('session_id', '')->lockForUpdate()->first();
                if ($existing) {
                    return $existing->setAttribute('was_existing', true);
                }

                return AttendanceRecord::create([
                    'student_id' => $student->id,
                    'instructor_id' => null,
                    'date' => $date,
                    'session_id' => '',
                    'status' => $settings->isLateAt($now) ? 'Late' : 'Present',
                    'method' => 'qr',
                    'checked_in_at' => now(),
                ]);
            });
        } catch (UniqueConstraintViolationException) {
            $record = AttendanceRecord::where('student_id', $student->id)->whereDate('date', $date)->where('session_id', '')->first()?->setAttribute('was_existing', true);
        }
        if ($record?->getAttribute('was_existing')) {
            $when = $record->checked_in_at?->setTimezone($settings->timezone)->format('g:i A');

            return $reject(409, 'already_checked_in', $record->method === 'qr'
                ? "You already checked in today at {$when}."
                : "Your attendance for today is already recorded ({$record->status}).",
                ['attendance_record_id' => $record->id]);
        }

        $message = $record->status === 'Late'
            ? 'Checked in — marked Late (after '.$settings->late_after.').'
            : 'Checked in — you are marked Present.';
        $checkIn = AttendanceCheckIn::create([...$log, 'attendance_record_id' => $record->id, 'result' => 'accepted', 'reason' => 'accepted', 'message' => $message]);

        return ['ok' => true, 'status' => 201, 'reason' => 'accepted', 'message' => $message, 'record' => $record, 'checkIn' => $checkIn];
    }

    /** Great-circle distance in metres (haversine). */
    public static function distanceM(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 2 * $r * asin(min(1.0, sqrt($a)));
    }

    public function openingText(AttendanceSetting $s): string
    {
        $names = [1 => 'Mon', 2 => 'Tue', 3 => 'Wed', 4 => 'Thu', 5 => 'Fri', 6 => 'Sat', 7 => 'Sun'];
        $days = implode(', ', array_map(fn ($d) => $names[$d] ?? $d, $s->check_in_days ?: array_keys($names)));

        return "{$days}, {$s->check_in_opens}–{$s->check_in_closes} (institute time)";
    }

    /** True if the previous reading from this account implies moving faster than is possible. */
    private function impossibleTravel(string $userId, float $lat, float $lng, Carbon $at): bool
    {
        $previous = AttendanceCheckIn::where('user_id', $userId)
            ->whereNotNull('latitude')->whereNotNull('longitude')->whereNotNull('location_at')
            ->where('created_at', '>=', now()->subSeconds(self::TRAVEL_CHECK_WINDOW_S))
            ->latest('id')->first();
        if (! $previous) {
            return false;
        }
        $seconds = max(1, abs($at->getTimestamp() - $previous->location_at->getTimestamp()));
        $metres = self::distanceM($lat, $lng, $previous->latitude, $previous->longitude);
        // Allow for both readings' uncertainty before judging the speed.
        $metres = max(0, $metres - ($previous->accuracy_m ?? 0) - 100);

        return $metres / $seconds > self::MAX_PLAUSIBLE_SPEED_MPS;
    }
}
