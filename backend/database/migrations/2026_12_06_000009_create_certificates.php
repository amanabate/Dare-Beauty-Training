<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Completion certificates. Each has a unique number (DARE-2026-CERT-0001) and an unguessable
 * verification token: the QR code on the certificate opens the public verification page with it.
 * One valid certificate per student and program (active_key is unique, and null once revoked or
 * replaced). The holder's name and program are kept as printed, so the record stays verifiable
 * even if the student is later changed or deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('certificates', function (Blueprint $table) {
            $table->string('id', 30)->primary();
            $table->string('student_id', 20)->nullable()->index();
            $table->string('program_id', 60)->nullable();
            $table->string('active_key', 200)->nullable()->unique();
            $table->string('verify_token', 64)->unique();
            $table->string('holder_name', 150);
            $table->string('program_name', 150);
            $table->string('program_duration', 60)->nullable();
            $table->date('completion_date');
            $table->string('grade', 60)->nullable();
            $table->enum('status', ['issued', 'revoked', 'replaced'])->default('issued')->index();
            $table->timestamp('issued_at');
            $table->string('issued_by', 40)->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->string('revoked_by', 40)->nullable();
            $table->string('revoke_reason', 255)->nullable();
            $table->string('replaced_by', 30)->nullable();
            $table->unsignedInteger('print_count')->default(0);
            $table->unsignedInteger('download_count')->default(0);
            $table->timestamp('last_printed_at')->nullable();
            $table->timestamps();

            $table->foreign('student_id')->references('id')->on('students')->nullOnDelete();
            $table->foreign('issued_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('revoked_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('certificates');
    }
};
