<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('students', function (Blueprint $table) {
            $table->string('id', 20)->primary(); // e.g. REG-2026-001
            $table->string('user_id', 40)->nullable()->unique();
            $table->string('instructor_id', 20)->nullable()->index();
            $table->string('name');
            $table->enum('gender', ['Female', 'Male', 'Other'])->nullable();
            $table->string('course')->index();
            $table->string('duration', 30);
            $table->enum('status', ['Active', 'Graduated', 'At Risk', 'Suspended', 'Withdrawn'])->default('Active')->index();
            $table->string('phone', 40)->nullable();
            $table->string('email')->nullable()->unique();
            $table->unsignedTinyInteger('attendance')->default(0); // percent
            $table->enum('fee_status', ['Paid', 'Pending', 'Partial', 'Overdue'])->default('Pending');
            $table->decimal('balance', 10, 2)->default(0); // ETB
            $table->string('competency', 50)->nullable();
            $table->date('reg_date');
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            $table->foreign('instructor_id')->references('id')->on('instructors')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('students');
    }
};
