<?php

namespace Tests;

use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** Authorization header carrying a real JWT for the given user. */
    protected function bearer(User $user): array
    {
        return ['Authorization' => 'Bearer '.app(JwtService::class)->issue($user)];
    }
}
