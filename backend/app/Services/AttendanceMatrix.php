<?php

namespace App\Services;

use App\Models\AttendanceRecord;
use App\Models\AttendanceSetting;
use App\Models\Student;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Support\Collection;

/**
 * The attendance "Activity Matrix": every class day of a student's year, filled from real
 * attendance records (QR check-ins and staff marks).
 *
 * Rules (the frontend paints cells by the same rules):
 *  - a day with a record shows that record (Present / Late / Absent);
 *  - a class day (an open check-in weekday) that has passed with no record counts as Absent,
 *    but only from when attendance tracking began (the first record in the institute) and from
 *    the student's registration date;
 *  - today without a record is still open; future days and closed weekdays are not class days.
 */
class AttendanceMatrix
{
    /** The first day the institute recorded any attendance, or null before the first one. */
    public static function trackingFrom(): ?string
    {
        $first = AttendanceRecord::min('date');

        return $first ? substr((string) $first, 0, 10) : null;
    }

    /** @return int[] ISO weekdays 1 (Mon) … 7 (Sun) that are class days. */
    public static function classDays(AttendanceSetting $settings): array
    {
        return array_map('intval', $settings->check_in_days ?: [1, 2, 3, 4, 5, 6]);
    }

    /** Records of these students between two dates, as [studentId][Y-m-d] => cell. */
    public static function cells(Collection $studentIds, string $from, string $to): array
    {
        $out = [];
        AttendanceRecord::with('instructor:id,name')
            ->whereIn('student_id', $studentIds)
            ->whereDate('date', '>=', $from)
            ->whereDate('date', '<=', $to)
            ->orderBy('session_id') // the whole-day record ('') wins over session records
            ->get()
            ->each(function (AttendanceRecord $r) use (&$out) {
                $date = substr((string) $r->date, 0, 10);
                if (isset($out[$r->student_id][$date])) {
                    return;
                }
                $out[$r->student_id][$date] = [
                    'status' => strtolower($r->status),
                    'method' => $r->method ?? 'manual',
                    'checkedInAt' => $r->checked_in_at?->toIso8601String(),
                    'markedBy' => $r->instructor?->name,
                    'updatedAt' => $r->updated_at?->toIso8601String(),
                ];
            });

        return $out;
    }

    /**
     * Attendance totals for one student over all time.
     *
     * @return array{classDays:int, present:int, late:int, absent:int, rate:int|null}
     */
    public static function totals(Student $student, ?AttendanceSetting $settings = null, ?string $trackingFrom = null): array
    {
        $settings ??= AttendanceSetting::current();
        $trackingFrom ??= self::trackingFrom();
        $empty = ['classDays' => 0, 'present' => 0, 'late' => 0, 'absent' => 0, 'rate' => null];
        if (! $trackingFrom) {
            return $empty;
        }

        $today = $settings->localNow()->toDateString();
        $start = max($trackingFrom, $student->reg_date?->toDateString() ?? $trackingFrom);
        $records = self::cells(collect([$student->id]), $start, $today)[$student->id] ?? [];
        $days = self::classDays($settings);

        $t = $empty;
        foreach (CarbonPeriod::create($start, $today) as $day) {
            /** @var Carbon $day */
            $date = $day->toDateString();
            $status = $records[$date]['status'] ?? null;
            if ($status === null) {
                // Only a passed class day without a record is a missed day.
                if ($date === $today || ! in_array($day->isoWeekday(), $days, true)) {
                    continue;
                }
                $status = 'absent';
            }
            $t['classDays']++;
            $t[$status]++;
        }
        $t['rate'] = $t['classDays'] > 0 ? (int) round(($t['present'] + $t['late']) * 100 / $t['classDays']) : null;

        return $t;
    }

    /** Keep students.attendance (the % in the Students list) in step with the records. */
    public static function refreshRate(string $studentId): void
    {
        $student = Student::find($studentId);
        if (! $student) {
            return;
        }
        $rate = self::totals($student)['rate'];
        if ($rate !== null && $student->attendance !== $rate) {
            $student->forceFill(['attendance' => $rate])->saveQuietly();
        }
    }
}
