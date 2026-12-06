<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One practical assessment score (see the assessments migration). */
class Assessment extends Model
{
    /** Highest max score an assessment can have. */
    public const MAX_SCORE_LIMIT = 200;

    protected $fillable = [
        'student_id', 'instructor_id', 'graded_by', 'graded_by_name', 'unit', 'date', 'score', 'max_score', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'date' => 'date:Y-m-d',
            'score' => 'float',
            'max_score' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        // The student's competency always follows their assessments.
        static::saved(fn (Assessment $a) => self::refreshCompetency($a->student_id));
        static::deleted(fn (Assessment $a) => self::refreshCompetency($a->student_id));
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    /** Result in percent of this assessment's own max score. */
    public function percent(): float
    {
        return $this->max_score > 0 ? $this->score / $this->max_score * 100 : 0;
    }

    public static function competencyFor(float $percent): string
    {
        return match (true) {
            $percent >= 90 => 'Highly Competent',
            $percent >= 75 => 'Competent',
            default => 'Developing Competence',
        };
    }

    /** Average percent of a student's assessments (null when they have none). */
    public static function averageFor(string $studentId): ?int
    {
        $rows = static::where('student_id', $studentId)->get(['score', 'max_score']);

        return $rows->isEmpty() ? null : (int) round($rows->avg(fn (Assessment $a) => $a->percent()));
    }

    public static function refreshCompetency(string $studentId): void
    {
        $avg = self::averageFor($studentId);
        if ($avg !== null) {
            Student::whereKey($studentId)->update(['competency' => self::competencyFor($avg)]);
        }
    }

    public function toApi(): array
    {
        return [
            'id' => (string) $this->id,
            'studentId' => $this->student_id,
            'unit' => $this->unit,
            'date' => $this->date?->toDateString(),
            'score' => $this->score,
            'maxScore' => $this->max_score,
            'percent' => (int) round($this->percent()),
            'competency' => self::competencyFor($this->percent()),
            'notes' => $this->notes ?? '',
            'gradedBy' => $this->graded_by_name ?? '',
            'createdAt' => $this->created_at?->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }
}
