<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_records', function (Blueprint $table) {
            $table->id();
            $table->string('student_id', 20);
            $table->string('instructor_id', 20)->nullable()->index();
            $table->date('date')->index();
            // '' rather than NULL so the unique key below also covers records without a session.
            $table->string('session_id', 50)->default('');
            $table->enum('status', ['Present', 'Absent', 'Late']);
            $table->timestamps();

            $table->unique(['student_id', 'date', 'session_id']);
            $table->foreign('student_id')->references('id')->on('students')->cascadeOnDelete();
            $table->foreign('instructor_id')->references('id')->on('instructors')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_records');
    }
};
