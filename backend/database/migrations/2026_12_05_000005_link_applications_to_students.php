<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            // The student record created when the application was approved.
            $table->string('student_id', 20)->nullable()->after('status');
            $table->text('rejection_reason')->nullable()->after('student_id');
            // Where the applicant says they paid (e.g. "Commercial Bank of Ethiopia").
            $table->string('payment_method', 120)->nullable()->after('payment_receipt_path');
            // Program durations read like "3 Months (Basic to Intermediate)".
            $table->string('duration', 80)->change();
        });

        Schema::table('students', function (Blueprint $table) {
            $table->string('duration', 80)->change();
        });
    }

    public function down(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            $table->dropColumn(['student_id', 'rejection_reason', 'payment_method']);
        });
    }
};
