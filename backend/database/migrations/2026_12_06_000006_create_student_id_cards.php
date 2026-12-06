<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Student ID cards. Every student gets one automatically when they are registered; each row is
 * one issued card, so the table is also the issuance history. A student has at most one ACTIVE
 * card: `active_student_id` holds the student id only while the card is active, and is unique.
 * Students also get an optional photo for the card.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->string('photo_path')->nullable()->after('reg_date');
        });

        Schema::create('student_id_cards', function (Blueprint $table) {
            $table->string('id', 24)->primary(); // card number, e.g. DBI-2026-00001
            $table->string('student_id', 20)->index();
            // = student_id while the card is active, otherwise null: one active card per student.
            $table->string('active_student_id', 20)->nullable()->unique();
            $table->unsignedSmallInteger('version')->default(1);
            $table->string('status', 12)->default('active'); // active | replaced
            $table->string('academic_year', 9); // e.g. 2026/27
            // What the card said when it was issued (the card itself always shows the live record).
            $table->string('holder_name');
            $table->string('program_name')->nullable();
            $table->string('issue_reason', 20); // registration | backfill | regenerated
            $table->timestamp('issued_at');
            $table->string('issued_by', 40)->nullable(); // null = issued automatically
            $table->timestamp('replaced_at')->nullable();
            $table->string('replaced_by', 40)->nullable();
            $table->string('replace_reason', 255)->nullable();
            $table->unsignedInteger('print_count')->default(0);
            $table->timestamp('last_printed_at')->nullable();
            $table->unsignedInteger('download_count')->default(0);
            $table->timestamp('last_downloaded_at')->nullable();
            $table->timestamps();

            $table->unique(['student_id', 'version']);
            $table->foreign('student_id')->references('id')->on('students')->cascadeOnDelete();
            $table->foreign('issued_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('replaced_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('student_id_cards');
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn('photo_path');
        });
    }
};
