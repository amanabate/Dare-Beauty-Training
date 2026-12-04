<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('applications', function (Blueprint $table) {
            $table->string('id', 20)->primary(); // e.g. APP-8801
            $table->string('full_name');
            $table->string('email')->nullable()->index();
            $table->string('phone', 40);
            $table->string('program_id', 100);
            $table->string('duration', 30);
            $table->enum('gender', ['female', 'male', 'other'])->nullable();
            $table->enum('preferred_shift', ['morning', 'afternoon', 'weekend'])->nullable();
            $table->string('education_level', 100)->nullable();
            $table->text('message')->nullable();
            $table->string('payment_receipt_path')->nullable();
            $table->enum('status', ['Pending Approval', 'Approved', 'Rejected'])->default('Pending Approval')->index();
            $table->string('reviewed_by', 40)->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();

            $table->index('created_at');
            $table->foreign('reviewed_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('applications');
    }
};
