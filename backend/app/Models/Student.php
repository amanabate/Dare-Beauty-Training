<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedSequentialId;
use App\Services\StudentIdCards;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class Student extends Model
{
    use HasFactory, HasPrefixedSequentialId;

    protected $fillable = [
        'id', 'user_id', 'instructor_id', 'program_id', 'name', 'gender', 'course', 'duration', 'status',
        'phone', 'email', 'attendance', 'fee_status', 'balance', 'competency', 'reg_date', 'photo_path',
    ];

    protected function casts(): array
    {
        return [
            'attendance' => 'integer',
            'balance' => 'decimal:2',
            'reg_date' => 'date:Y-m-d',
        ];
    }

    protected function idPrefix(): string
    {
        return 'REG-'.now()->year.'-';
    }

    protected static function booted(): void
    {
        // Keep the program link and the course name in step: the course is always written with
        // the program's exact name, so a student shows under the same program on every page.
        static::saving(function (Student $student) {
            if ($student->isDirty('program_id') && $student->program_id) {
                $student->course = Program::find($student->program_id)?->name ?? $student->course;
            } elseif ($student->isDirty('course')) {
                $program = Program::matchCourse($student->course);
                $student->program_id = $program?->id;
                $student->course = $program?->name ?? trim((string) $student->course);
            }
        });

        // The photo file goes with the student (their cards go with the database row).
        static::deleted(function (Student $student) {
            if ($student->photo_path) {
                Storage::disk('local')->delete($student->photo_path);
            }
        });

        // Every new student gets their ID card automatically, once the registration is saved.
        // A failure here never undoes the registration: the card is issued on the next retry
        // (StudentIdCards::ensureMissing, run by the scheduler and when the admin opens the cards).
        static::created(function (Student $student) {
            DB::afterCommit(function () use ($student) {
                try {
                    app(StudentIdCards::class)->ensureFor($student);
                } catch (\Throwable $e) {
                    Log::warning('Student ID card could not be issued at registration; will retry.', ['student' => $student->id, 'error' => $e->getMessage()]);
                }
            });
        });
    }

    public function idCards(): HasMany
    {
        return $this->hasMany(StudentIdCard::class);
    }

    public function activeIdCard(): HasOne
    {
        return $this->hasOne(StudentIdCard::class)->whereNotNull('active_student_id');
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class);
    }

    public function feePayments(): HasMany
    {
        return $this->hasMany(FeePayment::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function instructor(): BelongsTo
    {
        return $this->belongsTo(Instructor::class);
    }

    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceRecord::class);
    }

    /**
     * The students this user may see and mark: an admin sees everyone; an instructor sees the
     * students assigned to them and those in the programs they teach; anyone else nobody.
     */
    public static function visibleTo(User $user): Builder
    {
        if ($user->role === User::ROLE_ADMIN) {
            return static::query();
        }
        $instructor = $user->role === User::ROLE_INSTRUCTOR ? Instructor::where('user_id', $user->id)->first() : null;
        if (! $instructor) {
            return static::query()->whereRaw('1 = 0');
        }
        $programs = array_values(array_filter($instructor->subjects ?: [$instructor->course]));

        return static::query()->where(fn ($q) => $q
            ->where('instructor_id', $instructor->id)
            ->when($programs, fn ($q) => $q->orWhereIn('course', $programs)));
    }
}
