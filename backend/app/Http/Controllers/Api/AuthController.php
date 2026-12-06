<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Application;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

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

        // Accounts are made by the Enrollment Application and open once an admin approves it.
        if ($user->role === User::ROLE_APPLICANT) {
            return $this->notApprovedYet($user);
        }

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ]);
    }

    /**
     * POST /api/auth/refresh → { token, user }
     *
     * Swaps the current token (still valid, or expired within the refresh window) for a fresh
     * one, so people stay signed in until they log out. The account must still exist and be
     * allowed in; the role comes from the database, not the old token.
     */
    public function refresh(Request $request): JsonResponse
    {
        $payload = ($token = $request->bearerToken()) ? $this->jwt->verifyForRefresh($token) : null;
        $user = $payload ? User::find($payload['sub'] ?? null) : null;
        if (! $user) {
            return response()->json(['error' => 'Please sign in again.'], 401);
        }
        if ($user->role === User::ROLE_APPLICANT) {
            return $this->notApprovedYet($user);
        }

        return response()->json([
            'token' => $this->jwt->issue($user),
            'user' => (new UserResource($user))->resolve($request),
        ]);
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

    /**
     * 403 for an applicant who signs in before their enrollment is approved: "under review" while
     * the admin checks the payment, "rejected" with the reason, or "not_enrolled". No token.
     */
    private function notApprovedYet(User $user): JsonResponse
    {
        $application = Application::where('user_id', $user->id)
            ->orWhere(fn ($q) => $q->whereNull('user_id')->where('phone', $user->phone))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->first();

        [$status, $message] = match ($application?->status) {
            Application::STATUS_PENDING => ['under_review', 'Your application ('.$application->id.') is under review. The admin is checking your payment; you can log in once it is approved.'],
            Application::STATUS_REJECTED => ['rejected', 'Your enrollment application was not approved'
                .($application->rejection_reason ? ': '.$application->rejection_reason : '.')
                .' You can apply again from the Enrollment Application with the same phone number and password.'],
            default => ['not_enrolled', 'This account has no enrollment yet. Fill in the Enrollment Application with this phone number and password.'],
        };

        return response()->json([
            'error' => $message,
            'enrollmentStatus' => $status,
            'applicationId' => $application?->id,
        ], 403);
    }

    /** GET /api/auth/me → { user: <verified token payload> } */
    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $request->attributes->get('jwt_payload')]);
    }
}
