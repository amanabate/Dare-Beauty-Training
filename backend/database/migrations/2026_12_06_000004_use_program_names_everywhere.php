<?php

use App\Models\Program;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Students, instructors and student accounts were saved with short or old course names
 * ("Makeup Artistry", "Barbering & Grooming", "Nail Care Technology") that differ from the
 * programs' names. Rewrite them to the program's exact name, and link every student to it.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! DB::table('programs')->exists()) {
            return; // nothing to match against yet (fresh install: seeders use the right names)
        }
        $match = fn (?string $course): ?Program => $course === null ? null : Program::matchCourse($course);

        DB::table('students')->orderBy('id')->each(function ($row) use ($match) {
            $program = $row->program_id ? Program::find($row->program_id) : $match($row->course);
            if ($program && ($row->course !== $program->name || $row->program_id !== $program->id)) {
                DB::table('students')->where('id', $row->id)->update(['course' => $program->name, 'program_id' => $program->id]);
            }
        });

        DB::table('instructors')->orderBy('id')->each(function ($row) use ($match) {
            $subjects = json_decode((string) $row->subjects, true) ?: [];
            $newSubjects = array_values(array_unique(array_map(fn ($s) => $match((string) $s)?->name ?? $s, $subjects)));
            $newCourse = $match($row->course)?->name ?? $row->course;
            if ($newCourse !== $row->course || $newSubjects !== $subjects) {
                DB::table('instructors')->where('id', $row->id)->update(['course' => $newCourse, 'subjects' => json_encode($newSubjects)]);
            }
        });

        DB::table('users')->whereNotNull('program_enrolled')->orderBy('id')->each(function ($row) use ($match) {
            $name = $match($row->program_enrolled)?->name;
            if ($name && $name !== $row->program_enrolled) {
                DB::table('users')->where('id', $row->id)->update(['program_enrolled' => $name]);
            }
        });
    }

    public function down(): void
    {
        // Names only became consistent; nothing to undo.
    }
};
