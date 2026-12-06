<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A completion certificate (see the create_certificates migration). */
class Certificate extends Model
{
    use HasPrefixedSequentialId;

    public const ISSUED = 'issued';

    public const REVOKED = 'revoked';

    public const REPLACED = 'replaced';

    /** The grades a certificate can show. */
    public const GRADES = ['Pass with Distinction', 'Pass with Merit', 'Pass'];

    protected $fillable = [
        'id', 'student_id', 'program_id', 'active_key', 'verify_token', 'holder_name', 'program_name',
        'program_duration', 'completion_date', 'grade', 'status', 'issued_at', 'issued_by',
        'revoked_at', 'revoked_by', 'revoke_reason', 'replaced_by',
        'print_count', 'download_count', 'last_printed_at',
    ];

    protected $hidden = ['verify_token', 'active_key'];

    protected function casts(): array
    {
        return [
            'completion_date' => 'date',
            'issued_at' => 'datetime',
            'revoked_at' => 'datetime',
            'last_printed_at' => 'datetime',
            'print_count' => 'integer',
            'download_count' => 'integer',
        ];
    }

    /** DARE-2026-CERT-0001: numbered per year of issue. */
    protected function idPrefix(): string
    {
        return 'DARE-'.now()->year.'-CERT-';
    }

    protected function idPadding(): int
    {
        return 4;
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function issuer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by');
    }

    public function revoker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }

    public function isValid(): bool
    {
        return $this->status === self::ISSUED;
    }

    /** The key that allows one valid certificate per student and program. */
    public static function activeKeyFor(Student $student, string $programName): string
    {
        return $student->id.'|'.mb_strtolower(trim($programName));
    }

    /** Default grade from the student's competency. */
    public static function gradeFor(?string $competency): string
    {
        return match ($competency) {
            'Highly Competent' => 'Pass with Distinction',
            'Competent' => 'Pass with Merit',
            default => 'Pass',
        };
    }

    /** For the admin and the holder (includes the token the QR code needs). */
    public function toApi(): array
    {
        return [
            'number' => $this->id,
            'studentId' => $this->student_id,
            'holderName' => $this->holder_name,
            'programName' => $this->program_name,
            'programDuration' => $this->program_duration,
            'completionDate' => $this->completion_date?->toDateString(),
            'grade' => $this->grade,
            'status' => $this->status,
            'issuedAt' => $this->issued_at?->toIso8601String(),
            'issuedBy' => $this->issuer?->full_name,
            'revokedAt' => $this->revoked_at?->toIso8601String(),
            'revokedBy' => $this->revoker?->full_name,
            'revokeReason' => $this->revoke_reason,
            'replacedBy' => $this->replaced_by,
            'verifyToken' => $this->isValid() ? $this->verify_token : null,
            'printCount' => $this->print_count,
            'downloadCount' => $this->download_count,
            'lastPrintedAt' => $this->last_printed_at?->toIso8601String(),
        ];
    }

    /**
     * What anyone holding the QR link may see. Only a valid certificate shows the holder and
     * program; a revoked or replaced one shows only that it is no longer valid.
     */
    public function toPublic(): array
    {
        if (! $this->isValid()) {
            return [
                'status' => $this->status,
                'certificate' => [
                    'number' => $this->id,
                    'revokedAt' => $this->revoked_at?->toDateString(),
                ],
            ];
        }

        return [
            'status' => 'valid',
            'certificate' => [
                'number' => $this->id,
                'holderName' => $this->holder_name,
                'programName' => $this->program_name,
                'programDuration' => $this->program_duration,
                'completionDate' => $this->completion_date?->toDateString(),
                'issuedAt' => $this->issued_at?->toDateString(),
                'grade' => $this->grade,
            ],
        ];
    }
}
