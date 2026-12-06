<?php

namespace App\Services;

use App\Models\User;
use Firebase\JWT\ExpiredException;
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

    /**
     * The payload of a token that may be swapped for a fresh one: valid, or expired (with no time
     * limit when jwt.refresh_ttl is 0, the default). The signature is always checked.
     *
     * @return array<string, mixed>|null
     */
    public function verifyForRefresh(string $token): ?array
    {
        try {
            return $this->verify($token);
        } catch (ExpiredException $e) {
            // Thrown only after the signature was verified, so the payload is genuine.
            $payload = (array) $e->getPayload();
            $expiredFor = time() - (int) ($payload['exp'] ?? 0);
            $window = (int) config('jwt.refresh_ttl');

            return $window <= 0 || $expiredFor <= $window ? $payload : null;
        } catch (\Throwable) {
            return null;
        }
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
