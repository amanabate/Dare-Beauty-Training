<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Application extends Model
{
    use HasFactory, HasPrefixedSequentialId;

    public const STATUS_PENDING = 'Pending Approval';

    public const STATUS_APPROVED = 'Approved';

    public const STATUS_REJECTED = 'Rejected';

    protected $fillable = [
        'id', 'full_name', 'email', 'phone', 'program_id', 'duration', 'gender', 'preferred_shift',
        'education_level', 'message', 'payment_receipt_path', 'payment_method', 'status', 'student_id', 'user_id',
        'rejection_reason', 'reviewed_by', 'reviewed_at',
    ];

    protected function casts(): array
    {
        return ['reviewed_at' => 'datetime'];
    }

    protected function idPrefix(): string
    {
        return 'APP-';
    }

    protected function idPadding(): int
    {
        return 4;
    }

    protected function idStart(): int
    {
        return 8801;
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** The account created with this application. */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
