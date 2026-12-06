<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Custom payments next to (or instead of) the monthly plan: the admin names each one
 * ("Registration fee", "Kit & materials", "Exam fee"), sets its amount and when it is due.
 * Students pay them like a month: by submitting a receipt that the admin confirms.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('program_fees', function (Blueprint $table) {
            $table->id();
            $table->string('program_id', 100);
            $table->string('name', 80);
            $table->unsignedInteger('amount'); // ETB
            // Due this many days after the student registers (0 = on registration day)…
            $table->unsignedSmallInteger('due_days')->nullable();
            // …or on this fixed date. Exactly one of the two is set.
            $table->date('due_date')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->foreign('program_id')->references('id')->on('programs')->cascadeOnDelete();
        });

        Schema::table('fee_payments', function (Blueprint $table) {
            // Monthly payments have a month; custom payments have a program fee instead.
            $table->char('month', 7)->nullable()->change();
            $table->foreignId('program_fee_id')->nullable()->after('program_id')->constrained('program_fees')->nullOnDelete();
            // Kept so the payment still reads right if the admin later deletes the fee.
            $table->string('fee_name', 80)->nullable()->after('program_fee_id');
            $table->unique(['student_id', 'program_fee_id']);
        });
    }

    public function down(): void
    {
        Schema::table('fee_payments', function (Blueprint $table) {
            $table->dropUnique(['student_id', 'program_fee_id']);
            $table->dropConstrainedForeignId('program_fee_id');
            $table->dropColumn('fee_name');
        });
        Schema::dropIfExists('program_fees');
    }
};
