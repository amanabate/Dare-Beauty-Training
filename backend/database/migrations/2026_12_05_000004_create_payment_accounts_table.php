<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_accounts', function (Blueprint $table) {
            $table->string('id', 80)->primary(); // slug, e.g. cbe
            $table->string('name');
            $table->string('short_name', 40);
            $table->enum('type', ['bank', 'mobile'])->default('bank');
            $table->string('color', 7)->default('#C9A227');
            // A /images/... path, an https URL, or a small data:image/... upload.
            $table->mediumText('logo')->nullable();
            $table->string('account_name');
            $table->string('account_number', 60);
            // Hidden accounts stay in the admin list but are not offered on the application form.
            $table->enum('status', ['Active', 'Hidden'])->default('Active')->index();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        // Start with the usual Ethiopian options so the application form is never empty.
        // The numbers are placeholders: the admin sets the real ones in Finance → Payment Accounts.
        $now = now();
        $name = 'Dare Beauty Training Institute';
        DB::table('payment_accounts')->insert([
            ['id' => 'cbe', 'name' => 'Commercial Bank of Ethiopia', 'short_name' => 'CBE', 'type' => 'bank', 'color' => '#7B2C8F', 'logo' => '/images/banks/cbe.png', 'account_name' => $name, 'account_number' => '1000 0000 0000 0', 'status' => 'Active', 'sort_order' => 10, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'telebirr', 'name' => 'telebirr', 'short_name' => 'telebirr', 'type' => 'mobile', 'color' => '#0B7BC1', 'logo' => '/images/banks/telebirr.png', 'account_name' => $name, 'account_number' => '0900 000 000', 'status' => 'Active', 'sort_order' => 20, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'awash', 'name' => 'Awash Bank', 'short_name' => 'Awash', 'type' => 'bank', 'color' => '#F18A1F', 'logo' => '/images/banks/awash.png', 'account_name' => $name, 'account_number' => '0130 0000 0000 00', 'status' => 'Active', 'sort_order' => 30, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'abyssinia', 'name' => 'Bank of Abyssinia', 'short_name' => 'Abyssinia', 'type' => 'bank', 'color' => '#C9A227', 'logo' => '/images/banks/abyssinia.png', 'account_name' => $name, 'account_number' => '0000 0000 0', 'status' => 'Active', 'sort_order' => 40, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'dashen', 'name' => 'Dashen Bank', 'short_name' => 'Dashen', 'type' => 'bank', 'color' => '#1B3F8B', 'logo' => '/images/banks/dashen.png', 'account_name' => $name, 'account_number' => '0000 0000 0000 00', 'status' => 'Active', 'sort_order' => 50, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_accounts');
    }
};
