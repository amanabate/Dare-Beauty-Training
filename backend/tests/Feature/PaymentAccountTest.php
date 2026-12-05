<?php

namespace Tests\Feature;

use App\Models\PaymentAccount;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PaymentAccountTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->admin = User::find('usr-001');
    }

    private function newAccount(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Wegagen Bank',
            'shortName' => 'Wegagen',
            'type' => 'bank',
            'color' => '#E87722',
            'accountName' => 'Dare Beauty Training Institute',
            'accountNumber' => '0812 3456 7890 1',
        ], $overrides);
    }

    public function test_public_list_has_the_default_options_in_order(): void
    {
        $this->getJson('/api/payment-accounts')
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('data.0.id', 'cbe')
            ->assertJsonPath('data.0.shortName', 'CBE')
            ->assertJsonPath('data.0.logo', '/images/banks/cbe.png')
            ->assertJsonPath('data.1.type', 'mobile');
    }

    public function test_admin_adds_an_option_and_the_application_form_sees_it(): void
    {
        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount(), $this->bearer($this->admin))
            ->assertCreated()
            ->assertJsonPath('data.id', 'wegagen-bank')
            ->assertJsonPath('data.status', 'Active')
            ->assertJsonPath('data.sortOrder', 60);

        $this->getJson('/api/payment-accounts')->assertJsonCount(6, 'data')
            ->assertJsonPath('data.5.accountNumber', '0812 3456 7890 1');
    }

    public function test_admin_edits_hides_and_deletes_an_option(): void
    {
        $auth = $this->bearer($this->admin);

        $this->patchJson('/api/dashboard/payment-accounts/cbe', ['accountNumber' => '1000 1234 5678 9'], $auth)
            ->assertOk()->assertJsonPath('data.accountNumber', '1000 1234 5678 9');
        $this->getJson('/api/payment-accounts')->assertJsonPath('data.0.accountNumber', '1000 1234 5678 9');

        $this->patchJson('/api/dashboard/payment-accounts/dashen', ['status' => 'Hidden'], $auth)->assertOk();
        $this->getJson('/api/payment-accounts')->assertJsonCount(4, 'data');
        $this->getJson('/api/dashboard/payment-accounts', $auth)->assertJsonCount(5, 'data');

        $this->deleteJson('/api/dashboard/payment-accounts/awash', [], $auth)->assertOk();
        $this->assertNull(PaymentAccount::find('awash'));
    }

    public function test_uploaded_logo_must_be_a_raster_image(): void
    {
        $auth = $this->bearer($this->admin);

        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount([
            'logo' => 'data:image/png;base64,iVBORw0KGgo=',
        ]), $auth)->assertCreated();

        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount([
            'name' => 'Bad Logo Bank',
            'logo' => 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        ]), $auth)->assertStatus(400);
    }

    public function test_validation_messages(): void
    {
        $auth = $this->bearer($this->admin);

        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount(['accountNumber' => 'abc']), $auth)
            ->assertStatus(400);
        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount(['name' => 'Awash Bank']), $auth)
            ->assertStatus(400);
        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount(['type' => 'cash']), $auth)
            ->assertStatus(400);
    }

    public function test_only_admins_can_manage_options(): void
    {
        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount())->assertStatus(401);
        $this->postJson('/api/dashboard/payment-accounts', $this->newAccount(), $this->bearer(User::find('usr-003')))
            ->assertStatus(403);
        $this->patchJson('/api/dashboard/payment-accounts/cbe', ['accountNumber' => '1'], $this->bearer(User::find('usr-002')))
            ->assertStatus(403);
    }
}
