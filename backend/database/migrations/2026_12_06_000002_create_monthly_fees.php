<?php

use App\Models\Program;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Monthly tuition. Each program has its own plan (amount per month, how many months, the day of
 * the month it is due). Every student's monthly due dates follow from that plan and their
 * registration date; a student pays a month by submitting a receipt, which the admin confirms.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('programs', function (Blueprint $table) {
            // Null = no monthly plan set up for this program yet.
            $table->unsignedInteger('monthly_fee')->nullable()->after('fee');
            // Default number of monthly payments; a student's own duration ("6 Months") wins.
            $table->unsignedTinyInteger('fee_months')->default(3)->after('monthly_fee');
            // Due on this day of every month (1–28, so it exists in every month).
            $table->unsignedTinyInteger('fee_due_day')->default(5)->after('fee_months');
        });

        Schema::table('students', function (Blueprint $table) {
            $table->string('program_id', 100)->nullable()->after('course')->index();
            $table->foreign('program_id')->references('id')->on('programs')->nullOnDelete();
        });

        // Link existing students to their program from the course name they were saved with.
        DB::table('students')->whereNull('program_id')->orderBy('id')->each(function ($row) {
            if ($program = Program::matchCourse($row->course)) {
                DB::table('students')->where('id', $row->id)->update(['program_id' => $program->id]);
            }
        });

        Schema::create('fee_payments', function (Blueprint $table) {
            $table->string('id', 20)->primary(); // e.g. FEE-0001
            $table->string('student_id', 20);
            $table->string('program_id', 100)->nullable()->index();
            $table->char('month', 7); // "2026-05": the month this payment is for
            $table->date('due_date');
            $table->unsignedInteger('amount'); // ETB, taken from the program's plan when submitted
            $table->enum('status', ['Pending Verification', 'Confirmed', 'Rejected'])->default('Pending Verification')->index();
            $table->string('receipt_path')->nullable();
            $table->string('payment_method', 120)->nullable();
            $table->string('reference', 120)->nullable();
            $table->text('note')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamp('submitted_at');
            $table->string('reviewed_by', 40)->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();

            $table->unique(['student_id', 'month']);
            $table->foreign('student_id')->references('id')->on('students')->cascadeOnDelete();
            $table->foreign('program_id')->references('id')->on('programs')->nullOnDelete();
            $table->foreign('reviewed_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fee_payments');
        Schema::table('students', function (Blueprint $table) {
            $table->dropForeign(['program_id']);
            $table->dropColumn('program_id');
        });
        Schema::table('programs', function (Blueprint $table) {
            $table->dropColumn(['monthly_fee', 'fee_months', 'fee_due_day']);
        });
    }
};
