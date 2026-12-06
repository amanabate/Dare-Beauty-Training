<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\JwtService;
use Database\Seeders\UserSeeder;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(UserSeeder::class);
    }

    public function test_seeded_accounts_sign_in_with_their_configured_passwords(): void
    {
        foreach ([
            ['admin@darebeauty.edu.et', $this->demoPassword('admin'), 'Admin', '/dashboard/admin'],
            ['selamawit@darebeauty.edu.et', $this->demoPassword('instructor'), 'Instructor', null],
            ['bethlehem.worku@gmail.com', $this->demoPassword('student'), 'Student', null],
        ] as [$email, $password, $role]) {
            $this->postJson('/api/auth/signin', compact('email', 'password'))
                ->assertOk()
                ->assertJsonStructure(['token', 'user' => ['id', 'email', 'role', 'fullName', 'joinedDate']])
                ->assertJsonPath('user.role', $role)
                ->assertJsonMissingPath('user.password');
        }
    }

    public function test_signin_returns_the_same_user_shape_as_before(): void
    {
        $this->postJson('/api/auth/signin', ['email' => 'bethlehem.worku@gmail.com', 'password' => $this->demoPassword('student')])
            ->assertOk()
            ->assertJson(['user' => [
                'id' => 'usr-003',
                'email' => 'bethlehem.worku@gmail.com',
                'role' => 'Student',
                'fullName' => 'Bethlehem Worku',
                'joinedDate' => '2026-01-10',
                'programEnrolled' => 'Hair Dressing & Styling',
            ]]);
    }

    public function test_token_has_the_former_claims_and_a_seven_day_lifetime(): void
    {
        $token = $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et', 'password' => $this->demoPassword('admin')])->json('token');

        $payload = app(JwtService::class)->verify($token);
        $this->assertSame('usr-001', $payload['sub']);
        $this->assertSame('admin@darebeauty.edu.et', $payload['email']);
        $this->assertSame('Admin', $payload['role']);
        $this->assertSame('Dare Admin', $payload['fullName']);
        $this->assertSame(7 * 24 * 3600, $payload['exp'] - $payload['iat']);
        $this->assertSame('HS256', json_decode(base64_decode(explode('.', $token)[0]), true)['alg']);
    }

    public function test_signin_rejects_wrong_password_and_unknown_email(): void
    {
        $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et', 'password' => 'nope'])
            ->assertStatus(401)->assertExactJson(['error' => 'Invalid email, phone number or password.']);
        $this->postJson('/api/auth/signin', ['email' => 'ghost@example.com', 'password' => $this->demoPassword('admin')])
            ->assertStatus(401)->assertExactJson(['error' => 'Invalid email, phone number or password.']);
    }

    public function test_signin_requires_email_and_password(): void
    {
        $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et'])
            ->assertStatus(400)->assertJsonPath('error', 'Email or phone number and password are required.');
    }

    public function test_signin_email_is_case_insensitive(): void
    {
        $this->postJson('/api/auth/signin', ['email' => 'Admin@DareBeauty.edu.et', 'password' => $this->demoPassword('admin')])->assertOk();
    }

    public function test_me_returns_the_token_payload(): void
    {
        $user = User::find('usr-002');

        $this->getJson('/api/auth/me', $this->bearer($user))
            ->assertOk()
            ->assertJsonPath('user.sub', 'usr-002')
            ->assertJsonPath('user.role', 'Instructor')
            ->assertJsonPath('user.fullName', 'Selamawit Abera')
            ->assertJsonStructure(['user' => ['sub', 'email', 'role', 'fullName', 'iat', 'exp']]);
    }

    public function test_me_rejects_missing_invalid_expired_and_forged_tokens(): void
    {
        $this->getJson('/api/auth/me')->assertStatus(401)->assertExactJson(['error' => 'No token provided.']);
        $this->getJson('/api/auth/me', ['Authorization' => 'Bearer garbage'])
            ->assertStatus(401)->assertExactJson(['error' => 'Invalid or expired token.']);

        $expired = JWT::encode(['sub' => 'usr-001', 'iat' => time() - 100, 'exp' => time() - 10], config('jwt.secret'), 'HS256');
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer {$expired}"])->assertStatus(401);

        $forged = JWT::encode(['sub' => 'usr-001', 'role' => 'Admin', 'exp' => time() + 60], str_repeat('x', 40), 'HS256');
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer {$forged}"])->assertStatus(401);
    }

    public function test_token_stops_working_when_the_user_is_deleted(): void
    {
        $user = User::factory()->create();
        $headers = $this->bearer($user);
        $user->delete();

        $this->getJson('/api/auth/me', $headers)->assertStatus(401);
    }

    public function test_signin_is_rate_limited(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et', 'password' => 'bad']);
        }
        $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et', 'password' => $this->demoPassword('admin')])
            ->assertStatus(429)->assertJsonStructure(['error']);
    }

    public function test_signin_with_phone_number_in_any_common_format(): void
    {
        // Seeded as "+251 933 445 566".
        foreach (['0933445566', '+251933445566', '+251 933 445 566', '933-445-566', '(0933) 44 55 66'] as $phone) {
            $this->postJson('/api/auth/signin', ['login' => $phone, 'password' => $this->demoPassword('student')])
                ->assertOk()
                ->assertJsonPath('user.id', 'usr-003');
        }
    }

    public function test_login_field_also_takes_an_email(): void
    {
        $this->postJson('/api/auth/signin', ['login' => 'Admin@DareBeauty.edu.et', 'password' => $this->demoPassword('admin')])
            ->assertOk()->assertJsonPath('user.role', 'Admin');
    }

    public function test_phone_signin_rejects_wrong_password_and_unknown_number(): void
    {
        $this->postJson('/api/auth/signin', ['login' => '0933445566', 'password' => 'nope'])
            ->assertStatus(401)->assertExactJson(['error' => 'Invalid email, phone number or password.']);
        $this->postJson('/api/auth/signin', ['login' => '0999999999', 'password' => $this->demoPassword('student')])
            ->assertStatus(401);
        $this->postJson('/api/auth/signin', ['login' => '12', 'password' => $this->demoPassword('student')])
            ->assertStatus(401);
    }

    public function test_phone_key_follows_phone_changes(): void
    {
        $user = User::find('usr-003');
        $user->update(['phone' => '0944 11 22 33']);

        $this->postJson('/api/auth/signin', ['login' => '0933445566', 'password' => $this->demoPassword('student')])->assertStatus(401);
        $this->postJson('/api/auth/signin', ['login' => '+251944112233', 'password' => $this->demoPassword('student')])->assertOk();
    }

    public function test_shared_phone_number_asks_for_email(): void
    {
        // Older records may share a number; sign-in must not guess between them.
        User::factory()->create(['phone' => '0933445566', 'password' => $this->demoPassword('student')]);

        $this->postJson('/api/auth/signin', ['login' => '0933445566', 'password' => $this->demoPassword('student')])
            ->assertStatus(409)->assertJsonStructure(['error']);
    }

    public function test_reseeding_without_configured_passwords_keeps_the_current_ones(): void
    {
        $current = $this->demoPassword('admin');
        config(['seed.passwords' => ['admin' => null, 'instructor' => null, 'student' => null]]);
        $this->seed(UserSeeder::class);

        $this->postJson('/api/auth/signin', ['login' => '0911223344', 'password' => $current])->assertOk();
    }

    public function test_there_is_no_separate_signup_any_more(): void
    {
        // Accounts are created by the Enrollment Application (see ApplicationTest).
        $this->postJson('/api/auth/signup', ['fullName' => 'A B', 'phone' => '0955 00 00 01', 'password' => 'secret123'])
            ->assertNotFound();
        $this->assertDatabaseMissing('users', ['full_name' => 'A B']);
    }

    public function test_only_ethiopian_mobile_numbers_are_accepted(): void
    {
        foreach (['091123456', '09112345678', '0811234567', '+251 811 234 567', '+1 202 555 0100', '911234567', '+25191123456'] as $phone) {
            $this->assertFalse(User::isEthiopianPhone($phone), $phone);
        }
        foreach (['0911 234 567', '0711-234-567', '+251 911 234 568', '+251711234569'] as $phone) {
            $this->assertTrue(User::isEthiopianPhone($phone), $phone);
        }

        $this->patchJson('/api/auth/me', ['phone' => '12345678901'], $this->bearer(User::find('usr-003')))
            ->assertStatus(400)
            ->assertJsonPath('error', 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).');
    }

    public function test_user_adds_an_email_later_from_settings(): void
    {
        User::factory()->create([
            'full_name' => 'Almaz Bekele', 'email' => null, 'phone' => '0966 55 44 33',
            'password' => 'secret123', 'role' => User::ROLE_STUDENT,
        ]);
        $token = $this->postJson('/api/auth/signin', ['login' => '+251966554433', 'password' => 'secret123'])
            ->assertOk()->assertJsonPath('user.email', null)->json('token');
        $auth = ['Authorization' => "Bearer {$token}"];

        $response = $this->patchJson('/api/auth/me', ['email' => 'Almaz@Example.com'], $auth)
            ->assertOk()
            ->assertJsonPath('user.email', 'almaz@example.com')
            ->assertJsonStructure(['token']);
        $this->assertSame('almaz@example.com', app(JwtService::class)->verify($response->json('token'))['email']);

        // Both ways now sign in.
        $this->postJson('/api/auth/signin', ['login' => 'almaz@example.com', 'password' => 'secret123'])->assertOk();
        $this->postJson('/api/auth/signin', ['login' => '0966554433', 'password' => 'secret123'])->assertOk();

        // An empty email removes it again.
        $this->patchJson('/api/auth/me', ['email' => ''], $auth)->assertOk()->assertJsonPath('user.email', null);
    }

    public function test_settings_update_rejects_taken_or_invalid_values(): void
    {
        $auth = $this->bearer(User::find('usr-003'));

        $this->patchJson('/api/auth/me', ['email' => 'admin@darebeauty.edu.et'], $auth)
            ->assertStatus(409)->assertExactJson(['error' => 'Another account already uses this email.']);
        $this->patchJson('/api/auth/me', ['phone' => '+251 911 223 344'], $auth)
            ->assertStatus(409)->assertExactJson(['error' => 'Another account already uses this phone number.']);
        $this->patchJson('/api/auth/me', ['phone' => ''], $auth)->assertStatus(400);
        $this->patchJson('/api/auth/me', ['email' => 'nope'], $auth)->assertStatus(400);

        // Keeping your own phone in a different format is not a conflict.
        $this->patchJson('/api/auth/me', ['phone' => '0933445566', 'fullName' => 'Bethlehem W.'], $auth)
            ->assertOk()->assertJsonPath('user.fullName', 'Bethlehem W.');

        $this->patchJson('/api/auth/me', ['email' => 'x@example.com'])->assertStatus(401);
    }

    public function test_a_session_is_kept_alive_by_refreshing_the_token(): void
    {
        $user = User::find('usr-003');
        $jwt = app(JwtService::class);
        $old = $jwt->issue($user);

        // A valid token is swapped for a fresh one that works.
        Carbon::setTestNow(now()->addSecond());
        $new = $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer {$old}"])
            ->assertOk()->assertJsonPath('user.id', 'usr-003')->json('token');
        $this->assertNotEmpty($new);
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer {$new}"])->assertOk();

        // Expired 10 days ago: still refreshable (the student did not open the app for a while).
        $expired = JWT::encode(['sub' => 'usr-003', 'role' => 'Student', 'iat' => time() - 17 * 86400, 'exp' => time() - 10 * 86400], config('jwt.secret'), 'HS256');
        $this->getJson('/api/auth/me', ['Authorization' => "Bearer {$expired}"])->assertStatus(401);
        $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer {$expired}"])->assertOk();

        // Even a year later: everyone stays signed in until they log out.
        $yearOld = JWT::encode(['sub' => 'usr-003', 'iat' => time() - 400 * 86400, 'exp' => time() - 393 * 86400], config('jwt.secret'), 'HS256');
        $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer {$yearOld}"])->assertOk();

        // With a refresh window configured, a token expired longer ago than that is refused.
        config(['jwt.refresh_ttl' => 30 * 86400]);
        $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer {$yearOld}"])->assertStatus(401);
        config(['jwt.refresh_ttl' => 0]);

        // Forged, missing, or for a deleted account: sign in again.
        $forged = JWT::encode(['sub' => 'usr-003', 'exp' => time() + 3600], str_repeat('x', 40), 'HS256');
        $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer {$forged}"])->assertStatus(401);
        $this->postJson('/api/auth/refresh')->assertStatus(401);
        $gone = User::factory()->create(['role' => User::ROLE_STUDENT]);
        $goneToken = $jwt->issue($gone);
        $gone->delete();
        $this->postJson('/api/auth/refresh', [], ['Authorization' => "Bearer {$goneToken}"])->assertStatus(401);
        Carbon::setTestNow();
    }
}
