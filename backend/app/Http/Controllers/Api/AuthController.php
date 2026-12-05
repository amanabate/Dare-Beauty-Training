<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Student;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    private const BAD_PHONE = 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).';

    public function __construct(private readonly JwtService $jwt) {}

    /**
     * POST /api/auth/signin → { token, user }
     *
     * Sign in with an email address or a phone number. The field is `login`; `email` is still
     * accepted for older clients.
     */
    public function signin(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'login' => ['required_without:email', 'nullable', 'string', 'max:255'],
            'email' => ['required_without:login', 'nullable', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ], [
            'login.required_without' => 'Email or phone number and password are required.',
            'email.required_without' => 'Email or phone number and password are required.',
            'password.required' => 'Email or phone number and password are required.',
        ]);

        $login = trim((string) ($credentials['login'] ?? $credentials['email']));
        $invalid = response()->json(['error' => 'Invalid email, phone number or password.'], 401);

        if (User::looksLikePhone($login)) {
            $key = User::phoneKey($login);
            $matches = $key ? User::where('phone_key', $key)->limit(2)->get() : collect();
            if ($matches->count() > 1) {
                return response()->json([
                    'error' => 'More than one account uses this phone number. Please sign in with your email.',
                ], 409);
            }
            $user = $matches->first();
        } else {
            $user = User::where('email', strtolower($login))->first();
        }

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            return $invalid;
        }

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ]);
    }

    /**
     * POST /api/auth/signup → 201 { token, user }
     *
     * An account is made with a phone number; the email is optional and can be added later
     * from Settings (PATCH /api/auth/me).
     */
    public function signup(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fullName' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:40'],
            'email' => ['nullable', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
            // Admin accounts cannot be self-registered.
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_APPLICANT, User::ROLE_STUDENT, User::ROLE_INSTRUCTOR])],
            'programEnrolled' => ['nullable', 'string', 'max:255'],
        ], [
            'fullName.required' => 'Full name, phone number and password are required.',
            'phone.required' => 'Full name, phone number and password are required.',
            'password.required' => 'Full name, phone number and password are required.',
            'email.email' => 'Please enter a valid email address.',
            'role.in' => 'Invalid account role.',
        ]);

        $phoneKey = User::phoneKey($data['phone']);
        if (! $phoneKey || ! User::isEthiopianPhone($data['phone'])) {
            return response()->json(['error' => self::BAD_PHONE], 400);
        }
        // Phone numbers sign people in, so each one may belong to one account only.
        if (User::where('phone_key', $phoneKey)->exists()) {
            return response()->json(['error' => 'An account with this phone number already exists.'], 409);
        }

        $email = filled($data['email'] ?? null) ? strtolower(trim($data['email'])) : null;
        if ($email && User::where('email', $email)->exists()) {
            return response()->json(['error' => 'An account with this email already exists.'], 409);
        }

        $user = User::create([
            'full_name' => trim($data['fullName']),
            'email' => $email,
            'password' => $data['password'],
            'role' => $data['role'] ?? User::ROLE_APPLICANT,
            'phone' => trim($data['phone']),
            'program_enrolled' => $data['programEnrolled'] ?? null,
        ]);

        $this->linkToAdmittedStudent($user);

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ], 201);
    }

    /**
     * Someone who applied without an account and was admitted makes their account afterwards:
     * connect it to their student record so they get the student dashboard. Matches the phone
     * number AND the full name, so knowing a student's phone number alone is not enough.
     */
    private function linkToAdmittedStudent(User $user): void
    {
        if ($user->role !== User::ROLE_APPLICANT || ! $user->phone_key) {
            return;
        }

        $name = fn (?string $n) => mb_strtolower(preg_replace('/\s+/u', ' ', trim((string) $n)));

        $student = Student::whereNull('user_id')
            ->get()
            ->first(fn (Student $s) => User::phoneKey($s->phone) === $user->phone_key && $name($s->name) === $name($user->full_name));

        if ($student) {
            $student->update(['user_id' => $user->id]);
            $user->update(['role' => User::ROLE_STUDENT, 'program_enrolled' => $student->course]);
        }
    }

    /**
     * PATCH /api/auth/me → { token, user }
     *
     * The signed-in user updates their own name, phone number or email (for example, adding an
     * email they did not have at sign-up). Sending an empty email removes it. A fresh token is
     * returned because the token carries the name and email.
     */
    public function updateAccount(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $data = $request->validate([
            'fullName' => ['sometimes', 'required', 'string', 'max:255'],
            'phone' => ['sometimes', 'required', 'string', 'max:40'],
            'email' => ['sometimes', 'nullable', 'string', 'email', 'max:255'],
        ], [
            'fullName.required' => 'Full name cannot be empty.',
            'phone.required' => 'Phone number cannot be empty; it is used to sign in.',
            'email.email' => 'Please enter a valid email address.',
        ]);

        if (array_key_exists('phone', $data)) {
            $key = User::phoneKey($data['phone']);
            if (! $key || ! User::isEthiopianPhone($data['phone'])) {
                return response()->json(['error' => self::BAD_PHONE], 400);
            }
            if (User::where('phone_key', $key)->whereKeyNot($user->id)->exists()) {
                return response()->json(['error' => 'Another account already uses this phone number.'], 409);
            }
            $user->phone = trim($data['phone']);
        }

        if (array_key_exists('email', $data)) {
            $email = filled($data['email']) ? strtolower(trim($data['email'])) : null;
            if ($email && User::where('email', $email)->whereKeyNot($user->id)->exists()) {
                return response()->json(['error' => 'Another account already uses this email.'], 409);
            }
            $user->email = $email;
        }

        if (array_key_exists('fullName', $data)) {
            $user->full_name = trim($data['fullName']);
        }

        $user->save();

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ]);
    }

    /** GET /api/auth/me → { user: <verified token payload> } */
    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $request->attributes->get('jwt_payload')]);
    }
}
