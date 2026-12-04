<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('instructors', function (Blueprint $table) {
            $table->string('id', 20)->primary(); // e.g. INS-101
            $table->string('user_id', 40)->nullable()->unique();
            $table->string('name');
            $table->string('course');
            $table->json('subjects')->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('experience', 50)->nullable();
            $table->decimal('rating', 2, 1)->nullable();
            $table->enum('status', ['Active', 'Inactive', 'On Leave'])->default('Active')->index();
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('instructors');
    }
};
