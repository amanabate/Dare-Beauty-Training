<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\JwtService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Accepts "Authorization: Bearer <jwt>", verifies it and loads the user it names.
 * Optional route parameters restrict access to the listed roles, e.g. jwt:Admin,Instructor.
 */
class AuthenticateJwt
{
    public function __construct(private readonly JwtService $jwt) {}

    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $token = $request->bearerToken();
        if (! $token) {
            return response()->json(['error' => 'No token provided.'], 401);
        }

        try {
            $payload = $this->jwt->verify($token);
        } catch (Throwable) {
            return response()->json(['error' => 'Invalid or expired token.'], 401);
        }

        $user = User::find($payload['sub'] ?? null);
        if (! $user) {
            return response()->json(['error' => 'Invalid or expired token.'], 401);
        }

        // Authorise against the role stored in the database, not the one in the token,
        // so a role change or demotion takes effect immediately.
        if ($roles && ! $user->hasRole(...$roles)) {
            return response()->json(['error' => 'You do not have permission to perform this action.'], 403);
        }

        $request->setUserResolver(fn () => $user);
        $request->attributes->set('jwt_payload', $payload);

        return $next($request);
    }
}
