<?php

namespace Tests\Feature;

use App\Models\AccountInvite;
use App\Models\Instructor;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class InstructorInviteTest extends TestCase
{
    use RefreshDatabase;

    private array $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->admin = $this->bearer(User::find('usr-001'));
    }

    private function register(array $overrides = []): array
    {
        return $this->postJson('/api/dashboard/instructors', [
            'name' => 'Hana Girma',
            'phone' => '0912 345 678',
            'subjects' => ['Nail Care Technology'],
            'experience' => '4 Years',
            ...$overrides,
        ], $this->admin)->assertCreated()->json();
    }

    public function test_registering_an_instructor_creates_their_account_and_a_link(): void
    {
        $res = $this->register();

        $this->assertSame('invited', $res['data']['account']);
        $this->assertSame('Nail Technology & Nail Art', $res['data']['subjects'][0]);
        $this->assertSame(48, strlen($res['invite']['token']));
        $user = User::find($res['data']['userId']);
        $this->assertSame(User::ROLE_INSTRUCTOR, $user->role);
        $this->assertSame('Hana Girma', $user->full_name);
        // Only a hash of the link is stored.
        $this->assertDatabaseMissing('account_invites', ['token_hash' => $res['invite']['token']]);
        $this->assertDatabaseHas('account_invites', ['token_hash' => hash('sha256', $res['invite']['token'])]);
        // No password yet: signing in fails.
        $this->postJson('/api/auth/signin', ['login' => '0912345678', 'password' => 'anything1'])->assertStatus(401);
    }

    public function test_the_instructor_opens_the_link_creates_a_password_and_signs_in(): void
    {
        $token = $this->register()['invite']['token'];

        $this->getJson("/api/invites/{$token}")->assertOk()
            ->assertJsonPath('data.name', 'Hana Girma')
            ->assertJsonPath('data.role', 'Instructor')
            ->assertJsonPath('data.phone', '0912 345 678');

        $this->postJson("/api/invites/{$token}/accept", ['password' => 'short', 'passwordConfirmation' => 'short'])->assertStatus(400);
        $this->postJson("/api/invites/{$token}/accept", ['password' => 'beauty-2026', 'passwordConfirmation' => 'beauty-2027'])->assertStatus(400);

        $jwt = $this->postJson("/api/invites/{$token}/accept", ['password' => 'beauty-2026', 'passwordConfirmation' => 'beauty-2026'])
            ->assertOk()->assertJsonPath('user.role', 'Instructor')->json('token');
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer {$jwt}"])->assertOk();
        $this->getJson('/api/dashboard/students', ['Authorization' => "Bearer {$jwt}"])->assertOk();

        // Signs in later with phone number and the new password.
        $this->postJson('/api/auth/signin', ['login' => '+251 912 345 678', 'password' => 'beauty-2026'])->assertOk();

        // The link works once.
        $this->getJson("/api/invites/{$token}")->assertStatus(410)->assertJsonPath('reason', 'used');
        $this->postJson("/api/invites/{$token}/accept", ['password' => 'other-pass1', 'passwordConfirmation' => 'other-pass1'])->assertStatus(410);
        $this->postJson('/api/auth/signin', ['login' => '0912345678', 'password' => 'other-pass1'])->assertStatus(401);

        $instructor = $this->getJson('/api/dashboard/instructors', $this->admin)->json('data');
        $this->assertSame('active', collect($instructor)->firstWhere('name', 'Hana Girma')['account']);
    }

    public function test_links_expire_and_a_new_link_replaces_the_old_one(): void
    {
        $res = $this->register();
        $id = $res['data']['id'];
        $old = $res['invite']['token'];

        $new = $this->postJson("/api/dashboard/instructors/{$id}/invite", [], $this->admin)->assertOk()->json('invite.token');
        $this->getJson("/api/invites/{$old}")->assertStatus(410)->assertJsonPath('reason', 'replaced');
        $this->getJson("/api/invites/{$new}")->assertOk();
        $this->getJson('/api/invites/not-a-real-link')->assertStatus(404)->assertJsonPath('reason', 'invalid');

        Carbon::setTestNow(now()->addDays(AccountInvite::VALID_DAYS)->addMinute());
        $this->getJson("/api/invites/{$new}")->assertStatus(410)->assertJsonPath('reason', 'expired');
        Carbon::setTestNow();
    }

    public function test_an_instructor_without_an_account_gets_one_with_a_link(): void
    {
        $this->assertNull(Instructor::find('INS-102')->user_id);
        $token = $this->postJson('/api/dashboard/instructors/INS-102/invite', [], $this->admin)->assertOk()
            ->assertJsonPath('data.account', 'invited')->json('invite.token');
        $this->postJson("/api/invites/{$token}/accept", ['password' => 'barber-2026', 'passwordConfirmation' => 'barber-2026'])->assertOk();
        $this->postJson('/api/auth/signin', ['login' => '+251 92 888 9900', 'password' => 'barber-2026'])->assertOk()->assertJsonPath('user.role', 'Instructor');
    }

    public function test_registration_is_validated(): void
    {
        $this->postJson('/api/dashboard/instructors', ['name' => 'X', 'phone' => '12345', 'subjects' => ['Nail Care Technology']], $this->admin)
            ->assertStatus(400)->assertJsonStructure(['errors' => ['phone']]);
        $this->postJson('/api/dashboard/instructors', ['name' => 'X', 'phone' => '0912000000', 'subjects' => []], $this->admin)
            ->assertStatus(400)->assertJsonStructure(['errors' => ['subjects']]);
        $this->postJson('/api/dashboard/instructors', ['name' => 'X', 'phone' => '0912000000', 'subjects' => ['Rocket Science']], $this->admin)
            ->assertStatus(400)->assertJsonStructure(['errors' => ['subjects.0']]);
        // The phone number is the sign-in: it cannot belong to another account.
        $this->postJson('/api/dashboard/instructors', ['name' => 'X', 'phone' => '+251 922 334 455', 'subjects' => ['Nail Care Technology']], $this->admin)
            ->assertStatus(400)->assertJsonPath('errors.phone.0', 'This phone number already belongs to another account.');
    }

    public function test_editing_and_deleting_keep_the_account_in_step(): void
    {
        $res = $this->register();
        $id = $res['data']['id'];

        $this->patchJson("/api/dashboard/instructors/{$id}", ['name' => 'Hana G. Tesfaye', 'phone' => '0712 345 678', 'subjects' => ['Professional Makeup Artistry']], $this->admin)
            ->assertOk()->assertJsonPath('data.course', 'Professional Makeup Artistry');
        $user = User::find($res['data']['userId']);
        $this->assertSame('Hana G. Tesfaye', $user->full_name);
        $this->assertSame('0712 345 678', $user->phone);

        $this->deleteJson("/api/dashboard/instructors/{$id}", [], $this->admin)->assertOk();
        $this->assertNull(User::find($res['data']['userId']));
        $this->assertSame(0, AccountInvite::where('user_id', $res['data']['userId'])->count());
    }

    public function test_only_admins_register_instructors_or_send_links(): void
    {
        $instructor = $this->bearer(User::find('usr-002'));
        $this->postJson('/api/dashboard/instructors', [], $instructor)->assertStatus(403);
        $this->postJson('/api/dashboard/instructors/INS-102/invite', [], $instructor)->assertStatus(403);
        $this->postJson('/api/dashboard/instructors/INS-102/invite')->assertStatus(401);
    }
}
