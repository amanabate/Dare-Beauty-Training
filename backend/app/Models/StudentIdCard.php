<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One issued student ID card (see the student_id_cards migration). */
class StudentIdCard extends Model
{
    use HasPrefixedSequentialId;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_REPLACED = 'replaced';

    protected $fillable = [
        'id', 'student_id', 'active_student_id', 'version', 'status', 'academic_year', 'holder_name',
        'program_name', 'issue_reason', 'issued_at', 'issued_by', 'replaced_at', 'replaced_by',
        'replace_reason', 'print_count', 'last_printed_at', 'download_count', 'last_downloaded_at',
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'print_count' => 'integer',
            'download_count' => 'integer',
            'issued_at' => 'datetime',
            'replaced_at' => 'datetime',
            'last_printed_at' => 'datetime',
            'last_downloaded_at' => 'datetime',
        ];
    }

    protected function idPrefix(): string
    {
        return 'DBI-'.now()->year.'-';
    }

    protected function idPadding(): int
    {
        return 5;
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function issuer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by');
    }

    public function replacer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'replaced_by');
    }

    /** True when the student's name or program changed after this card was issued. */
    public function isOutdatedFor(Student $student): bool
    {
        return $this->holder_name !== $student->name || (string) $this->program_name !== (string) $student->course;
    }

    public function toApi(?Student $student = null): array
    {
        return [
            'cardNumber' => $this->id,
            'studentId' => $this->student_id,
            'version' => $this->version,
            'status' => $this->status,
            'academicYear' => $this->academic_year,
            'holderName' => $this->holder_name,
            'programName' => $this->program_name,
            'issueReason' => $this->issue_reason,
            'issuedAt' => $this->issued_at?->toIso8601String(),
            'issuedBy' => $this->issued_by ? ($this->issuer?->full_name ?? $this->issued_by) : null,
            'replacedAt' => $this->replaced_at?->toIso8601String(),
            'replacedBy' => $this->replaced_by ? ($this->replacer?->full_name ?? $this->replaced_by) : null,
            'replaceReason' => $this->replace_reason,
            'printCount' => $this->print_count,
            'lastPrintedAt' => $this->last_printed_at?->toIso8601String(),
            'downloadCount' => $this->download_count,
            'lastDownloadedAt' => $this->last_downloaded_at?->toIso8601String(),
            'outdated' => $student ? $this->isOutdatedFor($student) : false,
        ];
    }
}
