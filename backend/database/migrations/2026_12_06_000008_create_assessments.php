<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Practical assessments: an instructor's score for one student on one unit / module. Students
 * see their own; the student's competency follows their average.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessments', function (Blueprint $table) {
            $table->id();
            $table->string('student_id', 20)->index();
            $table->string('instructor_id', 20)->nullable()->index();
            $table->string('graded_by', 40)->nullable(); // user id
            $table->string('graded_by_name')->nullable(); // kept if the account is removed
            $table->string('unit', 150);
            $table->date('date')->index();
            $table->decimal('score', 6, 1);
            $table->unsignedSmallInteger('max_score')->default(100);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('student_id')->references('id')->on('students')->cascadeOnDelete();
            $table->foreign('instructor_id')->references('id')->on('instructors')->nullOnDelete();
            $table->foreign('graded_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assessments');
    }
};
