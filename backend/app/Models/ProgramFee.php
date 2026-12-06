<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/** A one-off payment the admin adds to a program, e.g. "Registration fee" or "Kit & materials". */
class ProgramFee extends Model
{
    protected $fillable = ['program_id', 'name', 'amount', 'due_days', 'due_date', 'sort_order'];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'due_days' => 'integer',
            'due_date' => 'date:Y-m-d',
            'sort_order' => 'integer',
        ];
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class);
    }

    /** When this fee is due for a student who registered on $registered. */
    public function dueFor(Carbon $registered): Carbon
    {
        return $this->due_date
            ? $this->due_date->copy()->startOfDay()
            : $registered->copy()->startOfDay()->addDays($this->due_days ?? 0);
    }

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'amount' => $this->amount,
            'dueType' => $this->due_date ? 'date' : 'days',
            'dueDays' => $this->due_date ? null : ($this->due_days ?? 0),
            'dueDate' => $this->due_date?->toDateString(),
        ];
    }
}
