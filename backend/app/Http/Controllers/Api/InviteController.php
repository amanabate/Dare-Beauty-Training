<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\AccountInvite;
use App\Services\JwtService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The page a sign-in link opens (/invite/{token}): shows whose account it is, then lets that
 * person create their password and signs them in. Public: the link's secret is the proof.
 */
class InviteController extends Controller
{
    private const MESSAGES = [
        'invalid' => 'This link is not valid. Check that you copied the whole link, or ask the institute office for a new one.',
        'used' => 'This link was already used to create a password. Sign in with your phone number and password.',
        'replaced' => 'A newer link was sent for this account, so this one no longer works. Use the newest link, or ask the office for a new one.',
        'expired' => 'This link has expired. Ask the institute office to send you a new one.',
    ];

    public function __construct(private readonly JwtService $jwt) {}

    /** GET /api/invites/{token} */
    public function show(string $token): JsonResponse
    {
        $invite = AccountInvite::findByToken($token);
        if ($error = $this->refuse($invite)) {
            return $error;
        }
        $user = $invite->user;

        return response()->json(['data' => [
            'name' => $user->full_name,
            'role' => $user->role,
            'phone' => $user->phone,
            'email' => $user->email,
            'expiresAt' => $invite->expires_at->toIso8601String(),
        ]]);
    }

    /** POST /api/invites/{token}/accept — { password, passwordConfirmation } → { token, user } */
    public function accept(Request $request, string $token): JsonResponse
    {
        $data = $request->validate([
            'password' => ['required', 'string', 'min:8', 'max:255'],
            'passwordConfirmation' => ['required', 'same:password'],
        ], [
            'password.required' => 'Create a password.',
            'password.min' => 'Use at least 8 characters for your password.',
            'passwordConfirmation.required' => 'Type your password again.',
            'passwordConfirmation.same' => 'The two passwords do not match.',
        ]);

        $user = DB::transaction(function () use ($token, $data) {
            $invite = AccountInvite::whereKey(AccountInvite::findByToken($token)?->id)->lockForUpdate()->first();
            if (! $invite || $invite->problem()) {
                return null;
            }
            $invite->update(['used_at' => now()]);
            $invite->user->update(['password' => $data['password']]);

            return $invite->user;
        });

        if (! $user) {
            return $this->refuse(AccountInvite::findByToken($token)) ?? response()->json(['error' => self::MESSAGES['invalid'], 'reason' => 'invalid'], 404);
        }

        return response()->json([
            'message' => 'Your password is set. Welcome!',
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ]);
    }

    private function refuse(?AccountInvite $invite): ?JsonResponse
    {
        if (! $invite || ! $invite->user) {
            return response()->json(['error' => self::MESSAGES['invalid'], 'reason' => 'invalid'], 404);
        }
        if ($reason = $invite->problem()) {
            return response()->json(['error' => self::MESSAGES[$reason], 'reason' => $reason], 410);
        }

        return null;
    }
}
