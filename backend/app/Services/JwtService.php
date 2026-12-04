<?php

namespace App\Services;

use App\Models\User;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use RuntimeException;

/**
 * HS256 JWTs with the same claims and lifetime the Node/jose backend issued:
 * { sub, email, role, fullName, iat, exp } valid for 7 days.
 */
class JwtService
{
    private const ALGORITHM = 'HS256';

    public function issue(User $user): string
    {
        $now = time();

        return JWT::encode([
            'sub' => $user->id,
            'email' => $user->email,
            'role' => $user->role,
            'fullName' => $user->full_name,
            'iat' => $now,
            'exp' => $now + (int) config('jwt.ttl'),
        ], $this->secret(), self::ALGORITHM);
    }

    /**
     * @return array<string, mixed> The verified payload.
     *
     * @throws \UnexpectedValueException|\DomainException When the token is invalid or expired.
     */
    public function verify(string $token): array
    {
        return (array) JWT::decode($token, new Key($this->secret(), self::ALGORITHM));
    }

    private function secret(): string
    {
        $secret = (string) config('jwt.secret');

        if (strlen($secret) < 32) {
            throw new RuntimeException('JWT_SECRET must be set to at least 32 characters.');
        }

        return $secret;
    }
}
