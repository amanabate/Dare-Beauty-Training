<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A student's payment for one month of tuition, or for one custom fee, submitted with a receipt. */
class FeePayment extends Model
{
    use HasPrefixedSequentialId;

    public const STATUS_PENDING = 'Pending Verification';

    public const STATUS_CONFIRMED = 'Confirmed';

    public const STATUS_REJECTED = 'Rejected';

    protected $fillable = [
        'id', 'student_id', 'program_id', 'program_fee_id', 'fee_name', 'month', 'due_date', 'amount', 'status', 'receipt_path',
        'payment_method', 'reference', 'note', 'rejection_reason', 'submitted_at', 'reviewed_by', 'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'due_date' => 'date:Y-m-d',
            'amount' => 'integer',
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    protected function idPrefix(): string
    {
        return 'FEE-';
    }

    protected function idPadding(): int
    {
        return 4;
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function programFee(): BelongsTo
    {
        return $this->belongsTo(ProgramFee::class);
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class);
    }
}
