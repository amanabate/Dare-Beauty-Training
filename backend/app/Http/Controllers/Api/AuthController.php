<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function __construct(private readonly JwtService $jwt) {}

    /** POST /api/auth/signin → { token, user } */
    public function signin(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ], [
            'email.required' => 'Email and password are required.',
            'password.required' => 'Email and password are required.',
        ]);

        $user = User::where('email', strtolower(trim($credentials['email'])))->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            return response()->json(['error' => 'Invalid email or password.'], 401);
        }

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ]);
    }

    /** POST /api/auth/signup → 201 { token, user } */
    public function signup(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fullName' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
            // Admin accounts cannot be self-registered.
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_APPLICANT, User::ROLE_STUDENT, User::ROLE_INSTRUCTOR])],
            'phone' => ['nullable', 'string', 'max:40'],
            'programEnrolled' => ['nullable', 'string', 'max:255'],
        ], [
            'fullName.required' => 'Full name, email, and password are required.',
            'email.required' => 'Full name, email, and password are required.',
            'password.required' => 'Full name, email, and password are required.',
            'role.in' => 'Invalid account role.',
        ]);

        $email = strtolower(trim($data['email']));
        if (User::where('email', $email)->exists()) {
            return response()->json(['error' => 'An account with this email already exists.'], 409);
        }

        $user = User::create([
            'full_name' => trim($data['fullName']),
            'email' => $email,
            'password' => $data['password'],
            'role' => $data['role'] ?? User::ROLE_APPLICANT,
            'phone' => $data['phone'] ?? null,
            'program_enrolled' => $data['programEnrolled'] ?? null,
        ]);

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ], 201);
    }

    /** GET /api/auth/me → { user: <verified token payload> } */
    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $request->attributes->get('jwt_payload')]);
    }
}
