<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lets people sign in with their phone number. `phone_key` is the phone in one comparable
 * form (see User::phoneKey), so "0911 22 33 44" and "+251911223344" find the same account.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone_key', 20)->nullable()->after('phone')->index();
        });

        DB::table('users')->whereNotNull('phone')->orderBy('id')->each(function ($row) {
            DB::table('users')->where('id', $row->id)->update(['phone_key' => User::phoneKey($row->phone)]);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['phone_key']);
            $table->dropColumn('phone_key');
        });
    }
};
