<?php

namespace Tests;

use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Str;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Seeded accounts get fresh random passwords every run; none are written in the code.
        config(['seed.passwords' => [
            'admin' => Str::random(20),
            'instructor' => Str::random(20),
            'student' => Str::random(20),
        ]]);
    }

    /** The password the seeder gave the "admin", "instructor" or "student" account in this test. */
    protected function demoPassword(string $account): string
    {
        return config("seed.passwords.{$account}");
    }

    /** Authorization header carrying a real JWT for the given user. */
    protected function bearer(User $user): array
    {
        return ['Authorization' => 'Bearer '.app(JwtService::class)->issue($user)];
    }
}
