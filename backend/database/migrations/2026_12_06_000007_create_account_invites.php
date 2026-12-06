<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One-time links that let a person the admin registered (an instructor) create their own
 * password and sign in. Only a hash of the link's secret is stored; a new link replaces the
 * old one, and a link works once and for a limited time.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_invites', function (Blueprint $table) {
            $table->id();
            $table->string('user_id', 40)->index();
            $table->string('token_hash', 64)->unique();
            $table->string('created_by', 40)->nullable();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_invites');
    }
};
