<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\JwtService;
use Database\Seeders\UserSeeder;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(UserSeeder::class);
    }

    public function test_demo_accounts_sign_in_with_their_original_passwords(): void
    {
        foreach ([
            ['admin@darebeauty.edu.et', 'admin123', 'Admin', '/dashboard/admin'],
            ['selamawit@darebeauty.edu.et', 'instructor123', 'Instructor', null],
            ['bethlehem.worku@gmail.com', 'student123', 'Student', null],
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
        $this->postJson('/api/auth/signin', ['email' => 'bethlehem.worku@gmail.com', 'password' => 'student123'])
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
        $token = $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et', 'password' => 'admin123'])->json('token');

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
            ->assertStatus(401)->assertExactJson(['error' => 'Invalid email or password.']);
        $this->postJson('/api/auth/signin', ['email' => 'ghost@example.com', 'password' => 'admin123'])
            ->assertStatus(401)->assertExactJson(['error' => 'Invalid email or password.']);
    }

    public function test_signin_requires_email_and_password(): void
    {
        $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et'])
            ->assertStatus(400)->assertJsonPath('error', 'Email and password are required.');
    }

    public function test_signin_email_is_case_insensitive(): void
    {
        $this->postJson('/api/auth/signin', ['email' => 'Admin@DareBeauty.edu.et', 'password' => 'admin123'])->assertOk();
    }

    public function test_signup_persists_the_account_which_can_then_sign_in(): void
    {
        $response = $this->postJson('/api/auth/signup', [
            'fullName' => 'Hawi Girma',
            'email' => 'hawi@example.com',
            'phone' => '+251 95 111 2233',
            'password' => 'secret-pass',
            'role' => 'Applicant',
        ])->assertCreated()
            ->assertJsonStructure(['token', 'user' => ['id', 'fullName', 'email', 'role', 'joinedDate']])
            ->assertJsonPath('user.role', 'Applicant')
            ->assertJsonPath('user.phone', '+251 95 111 2233');

        $this->assertStringStartsWith('usr-', $response->json('user.id'));
        $this->assertDatabaseHas('users', ['email' => 'hawi@example.com', 'role' => 'Applicant']);
        $this->assertNotSame('secret-pass', User::where('email', 'hawi@example.com')->value('password'));

        $this->postJson('/api/auth/signin', ['email' => 'hawi@example.com', 'password' => 'secret-pass'])->assertOk();
    }

    public function test_signup_defaults_role_to_applicant(): void
    {
        $this->postJson('/api/auth/signup', ['fullName' => 'A B', 'email' => 'ab@example.com', 'password' => 'x'])
            ->assertCreated()->assertJsonPath('user.role', 'Applicant');
    }

    public function test_signup_cannot_create_an_admin(): void
    {
        $this->postJson('/api/auth/signup', ['fullName' => 'Eve', 'email' => 'eve@example.com', 'password' => 'x', 'role' => 'Admin'])
            ->assertStatus(400)->assertJsonPath('error', 'Invalid account role.');
        $this->assertDatabaseMissing('users', ['email' => 'eve@example.com']);
    }

    public function test_signup_rejects_duplicate_email(): void
    {
        $this->postJson('/api/auth/signup', ['fullName' => 'Dup', 'email' => 'ADMIN@darebeauty.edu.et', 'password' => 'x'])
            ->assertStatus(409)->assertJsonPath('error', 'An account with this email already exists.');
    }

    public function test_signup_requires_name_email_and_password(): void
    {
        $this->postJson('/api/auth/signup', ['email' => 'a@example.com', 'password' => 'x'])
            ->assertStatus(400)->assertJsonPath('error', 'Full name, email, and password are required.');
        $this->postJson('/api/auth/signup', ['fullName' => 'X', 'email' => 'not-an-email', 'password' => 'x'])
            ->assertStatus(400);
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
        $this->postJson('/api/auth/signin', ['email' => 'admin@darebeauty.edu.et', 'password' => 'admin123'])
            ->assertStatus(429)->assertJsonStructure(['error']);
    }
}
