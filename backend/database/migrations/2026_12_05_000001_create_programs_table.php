<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('programs', function (Blueprint $table) {
            $table->string('id', 80)->primary(); // URL-safe slug, e.g. hair-dressing
            $table->string('name');
            $table->string('amharic_name')->nullable();
            $table->string('oromo_name')->nullable();
            $table->enum('category', ['hair', 'barber', 'makeup', 'nails', 'therapy', 'lashes', 'waxing'])->index();
            $table->string('duration', 60);
            $table->json('duration_options')->nullable();
            $table->text('description');
            $table->text('amharic_description')->nullable();
            $table->text('oromo_description')->nullable();
            $table->string('image', 2048)->nullable();
            $table->json('skills')->nullable();
            $table->json('amharic_skills')->nullable();
            $table->json('oromo_skills')->nullable();
            $table->json('training_units')->nullable();
            $table->string('certification')->nullable();
            $table->unsignedInteger('fee')->nullable(); // ETB
            $table->string('instructor')->nullable();
            $table->boolean('popular')->default(false);
            // Hidden programs stay in the admin list but are not shown on the public site.
            $table->enum('status', ['Active', 'Hidden'])->default('Active')->index();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('programs');
    }
};
