<?php

namespace App\Services;

use App\Models\Certificate;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Issues, revokes and reissues completion certificates. */
class Certificates
{
    /** Why this student cannot get a certificate now, or null when they can. */
    public function problem(Student $student): ?string
    {
        if ($student->status !== 'Graduated') {
            return "{$student->name} has not completed their program yet (status: {$student->status}). Set them to Graduated first.";
        }
        if (trim((string) $student->course) === '') {
            return "{$student->name} has no program.";
        }
        if ($this->activeFor($student)) {
            return "{$student->name} already has a valid certificate for {$student->course}.";
        }

        return null;
    }

    public function activeFor(Student $student): ?Certificate
    {
        return Certificate::where('active_key', Certificate::activeKeyFor($student, (string) $student->course))->first();
    }

    /**
     * Issue the student's certificate for their program, from their current record.
     *
     * @throws ValidationException when they are not eligible or already have one
     */
    public function issue(Student $student, User $by, string $completionDate, ?string $grade = null): Certificate
    {
        if ($problem = $this->problem($student)) {
            throw ValidationException::withMessages(['studentId' => [$problem]]);
        }

        try {
            return DB::transaction(fn () => $this->create($student, $by, $completionDate, $grade ?? Certificate::gradeFor($student->competency)));
        } catch (QueryException $e) {
            // Two admins at once: the unique key let only one through.
            if ($this->activeFor($student)) {
                throw ValidationException::withMessages(['studentId' => ["{$student->name} already has a valid certificate for {$student->course}."]]);
            }
            throw $e;
        }
    }

    public function revoke(Certificate $certificate, User $by, string $reason): Certificate
    {
        if (! $certificate->isValid()) {
            throw ValidationException::withMessages(['certificate' => ['This certificate is already no longer valid.']]);
        }
        $certificate->update([
            'status' => Certificate::REVOKED,
            'active_key' => null,
            'revoked_at' => now(),
            'revoked_by' => $by->id,
            'revoke_reason' => $reason,
        ]);

        return $certificate;
    }

    /**
     * Replace a certificate with a new one (new number and QR code) from the student's current
     * record — for example after their name was corrected. The old one stops verifying.
     */
    public function reissue(Certificate $certificate, User $by, ?string $reason, ?string $completionDate = null, ?string $grade = null): Certificate
    {
        if (! $certificate->isValid()) {
            throw ValidationException::withMessages(['certificate' => ['Only a valid certificate can be reissued.']]);
        }
        $student = $certificate->student;
        if (! $student) {
            throw ValidationException::withMessages(['certificate' => ['The student of this certificate no longer exists.']]);
        }

        return DB::transaction(function () use ($certificate, $student, $by, $reason, $completionDate, $grade) {
            $certificate->update([
                'status' => Certificate::REPLACED,
                'active_key' => null,
                'revoked_at' => now(),
                'revoked_by' => $by->id,
                'revoke_reason' => $reason ?: 'Reissued',
            ]);
            if ($problem = $this->problem($student)) {
                throw ValidationException::withMessages(['certificate' => [$problem]]);
            }
            $new = $this->create(
                $student, $by,
                $completionDate ?? $certificate->completion_date->toDateString(),
                $grade ?? $certificate->grade,
            );
            $certificate->update(['replaced_by' => $new->id]);

            return $new;
        });
    }

    private function create(Student $student, User $by, string $completionDate, ?string $grade): Certificate
    {
        $program = $student->program;

        return Certificate::create([
            'student_id' => $student->id,
            'program_id' => $program?->id,
            'active_key' => Certificate::activeKeyFor($student, (string) $student->course),
            'verify_token' => Str::random(40),
            'holder_name' => $student->name,
            'program_name' => $student->course,
            'program_duration' => $student->duration ?: $program?->duration,
            'completion_date' => $completionDate,
            'grade' => $grade,
            'status' => Certificate::ISSUED,
            'issued_at' => now(),
            'issued_by' => $by->id,
            'print_count' => 0,
            'download_count' => 0,
        ]);
    }
}
