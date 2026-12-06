<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Institute-wide QR attendance with GPS verification.
 *
 * - attendance_settings: one row — the institute's GPS point, allowed radius, how accurate and
 *   how fresh a phone's location must be, and when check-in is open.
 * - attendance_qr_codes: the ONE institute QR code. At most one row is active (enforced by a
 *   unique "active_slot" that is 1 only on the active row). Regenerating retires the old code.
 * - attendance_check_ins: an audit entry for every check-in attempt, accepted or rejected.
 * - attendance_records gains how the record was made (manual / qr) and when the student checked in.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_settings', function (Blueprint $table) {
            $table->id();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->unsignedInteger('radius_m')->default(100);
            $table->unsignedInteger('max_accuracy_m')->default(50);
            $table->unsignedInteger('max_location_age_s')->default(60);
            $table->string('timezone', 64)->default('Africa/Addis_Ababa');
            $table->string('check_in_opens', 5)->default('06:00');  // HH:MM, institute time
            $table->string('check_in_closes', 5)->default('18:00');
            $table->string('late_after', 5)->nullable()->default('08:45');
            $table->json('check_in_days')->nullable(); // ISO weekdays 1 (Mon) … 7 (Sun)
            $table->string('updated_by', 40)->nullable();
            $table->timestamps();
        });
        DB::table('attendance_settings')->insert([
            'id' => 1,
            'check_in_days' => json_encode([1, 2, 3, 4, 5, 6]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Schema::create('attendance_qr_codes', function (Blueprint $table) {
            $table->id();
            $table->char('token_hash', 64)->unique();  // sha256 of the token: how scans are looked up
            $table->text('token');                     // encrypted, so the admin can show the code again
            $table->enum('status', ['active', 'deactivated', 'replaced'])->default('active')->index();
            $table->unsignedTinyInteger('active_slot')->nullable()->unique(); // 1 on the active code only
            $table->string('created_by', 40)->nullable();
            $table->string('deactivated_by', 40)->nullable();
            $table->timestamp('deactivated_at')->nullable();
            $table->timestamps();

            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('deactivated_by')->references('id')->on('users')->nullOnDelete();
        });

        Schema::table('attendance_records', function (Blueprint $table) {
            $table->string('method', 10)->default('manual')->after('status'); // manual | qr
            $table->timestamp('checked_in_at')->nullable()->after('method');
        });

        Schema::create('attendance_check_ins', function (Blueprint $table) {
            $table->id();
            $table->string('user_id', 40)->nullable()->index();
            $table->string('student_id', 20)->nullable()->index();
            $table->foreignId('qr_code_id')->nullable()->constrained('attendance_qr_codes')->nullOnDelete();
            $table->foreignId('attendance_record_id')->nullable()->constrained('attendance_records')->nullOnDelete();
            $table->enum('result', ['accepted', 'rejected'])->index();
            $table->string('reason', 40);   // accepted, qr_replaced, out_of_range, …
            $table->string('message', 255);
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->float('accuracy_m')->nullable();
            $table->float('distance_m')->nullable();
            $table->timestamp('location_at')->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('created_at')->index();

            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            $table->foreign('student_id')->references('id')->on('students')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_check_ins');
        Schema::table('attendance_records', function (Blueprint $table) {
            $table->dropColumn(['method', 'checked_in_at']);
        });
        Schema::dropIfExists('attendance_qr_codes');
        Schema::dropIfExists('attendance_settings');
    }
};
