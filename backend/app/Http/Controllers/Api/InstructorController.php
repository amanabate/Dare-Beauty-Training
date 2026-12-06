<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\InstructorResource;
use App\Models\AccountInvite;
use App\Models\Instructor;
use App\Models\Program;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class InstructorController extends Controller
{
    private const BAD_PHONE = 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).';

    /** GET /api/dashboard/instructors */
    public function index(Request $request): JsonResponse
    {
        $instructors = $this->withAccount(Instructor::query())->withCount('students')->orderBy('id')->get();

        return response()->json(['data' => InstructorResource::collection($instructors)->resolve($request)]);
    }

    /** GET /api/dashboard/instructors/{id} */
    public function show(Request $request, Instructor $instructor): JsonResponse
    {
        return response()->json(['data' => $this->resource($request, $instructor)]);
    }

    /**
     * POST /api/dashboard/instructors → { data, invite: { token, expiresAt } }
     *
     * Registers an instructor and their sign-in account (phone number = login). They have no
     * password yet: the returned one-time link lets them create it. The link's secret is
     * returned only here.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules(), $this->messages());

        [$instructor, $token, $invite] = DB::transaction(function () use ($data, $request) {
            $user = User::create([
                'full_name' => $data['name'],
                'email' => isset($data['email']) && $data['email'] !== '' ? strtolower($data['email']) : null,
                'phone' => $data['phone'],
                // Unusable until they create their own password with the link.
                'password' => Str::random(64),
                'role' => User::ROLE_INSTRUCTOR,
            ]);
            $instructor = Instructor::create([
                'user_id' => $user->id,
                'name' => $data['name'],
                'course' => $data['subjects'][0],
                'subjects' => $data['subjects'],
                'phone' => $data['phone'],
                'experience' => $data['experience'] ?? null,
                'status' => $data['status'] ?? 'Active',
            ]);
            [$invite, $token] = AccountInvite::issue($user, $request->user());

            return [$instructor, $token, $invite];
        });

        return response()->json([
            'message' => "{$instructor->name} was registered as instructor {$instructor->id}. Share the sign-in link so they can create their password.",
            'data' => $this->resource($request, $instructor),
            'invite' => ['token' => $token, 'expiresAt' => $invite->expires_at->toIso8601String()],
        ], 201);
    }

    /** PATCH /api/dashboard/instructors/{id} — the sign-in account's name and phone follow. */
    public function update(Request $request, Instructor $instructor): JsonResponse
    {
        $data = $request->validate($this->rules($instructor), $this->messages());

        DB::transaction(function () use ($data, $instructor) {
            $fields = collect($data)->only(['name', 'phone', 'experience', 'status', 'subjects'])->all();
            if (isset($data['subjects'])) {
                $fields['course'] = $data['subjects'][0];
            }
            $instructor->update($fields);

            if ($instructor->user) {
                $account = collect(['full_name' => $data['name'] ?? null, 'phone' => $data['phone'] ?? null])->filter()->all();
                if (array_key_exists('email', $data)) {
                    $account['email'] = $data['email'] ? strtolower($data['email']) : null;
                }
                $instructor->user->update($account);
            }
        });

        return response()->json(['message' => 'Instructor updated.', 'data' => $this->resource($request, $instructor->refresh())]);
    }

    /** DELETE /api/dashboard/instructors/{id} — also closes their sign-in account. */
    public function destroy(Instructor $instructor): JsonResponse
    {
        DB::transaction(function () use ($instructor) {
            $user = $instructor->user;
            $instructor->delete();
            if ($user && $user->role === User::ROLE_INSTRUCTOR) {
                $user->delete();
            }
        });

        return response()->json(['id' => $instructor->id, 'message' => 'Instructor deleted.']);
    }

    /**
     * POST /api/dashboard/instructors/{id}/invite → { invite: { token, expiresAt } }
     *
     * A new sign-in link (the previous one stops working): for a link that expired or was lost,
     * a forgotten password, or an instructor who has no account yet (one is made).
     */
    public function invite(Request $request, Instructor $instructor): JsonResponse
    {
        $user = $instructor->user;
        if (! $user) {
            if (! User::isEthiopianPhone($instructor->phone)) {
                return response()->json(['error' => 'Add a valid phone number for this instructor first: it is their sign-in.'], 422);
            }
            if (User::where('phone_key', User::phoneKey($instructor->phone))->exists()) {
                return response()->json(['error' => 'Another account already uses this instructor\'s phone number. Change the phone number first.'], 422);
            }
            $user = DB::transaction(function () use ($instructor) {
                $user = User::create([
                    'full_name' => $instructor->name,
                    'phone' => $instructor->phone,
                    'password' => Str::random(64),
                    'role' => User::ROLE_INSTRUCTOR,
                ]);
                $instructor->update(['user_id' => $user->id]);

                return $user;
            });
        }

        [$invite, $token] = AccountInvite::issue($user, $request->user());

        return response()->json([
            'message' => "New sign-in link for {$instructor->name}. Any earlier link no longer works.",
            'data' => $this->resource($request, $instructor->refresh()),
            'invite' => ['token' => $token, 'expiresAt' => $invite->expires_at->toIso8601String()],
        ]);
    }

    private function resource(Request $request, Instructor $instructor): array
    {
        $fresh = $this->withAccount(Instructor::whereKey($instructor->id))->withCount('students')->firstOrFail();

        return (new InstructorResource($fresh))->resolve($request);
    }

    private function withAccount($query)
    {
        return $query->with(['user' => fn ($q) => $q->withCount([
            'invites',
            'invites as used_invites_count' => fn ($q) => $q->whereNotNull('used_at'),
        ])]);
    }

    private function rules(?Instructor $instructor = null): array
    {
        $required = $instructor ? 'sometimes' : 'required';
        $ownUser = $instructor?->user_id;

        return [
            'name' => [$required, 'string', 'max:255'],
            'phone' => [$required, 'string', 'max:40', function (string $attribute, mixed $value, \Closure $fail) use ($ownUser) {
                if (! User::isEthiopianPhone((string) $value)) {
                    $fail(self::BAD_PHONE);

                    return;
                }
                $taken = User::where('phone_key', User::phoneKey((string) $value))
                    ->when($ownUser, fn ($q) => $q->where('id', '!=', $ownUser))
                    ->exists();
                if ($taken) {
                    $fail('This phone number already belongs to another account.');
                }
            }],
            'email' => ['nullable', 'email', 'max:255', Rule::unique('users', 'email')->ignore($ownUser)],
            'subjects' => [$required, 'array', 'min:1'],
            'subjects.*' => ['string', 'max:255', function (string $attribute, mixed $value, \Closure $fail) {
                if (! Program::matchCourse((string) $value)) {
                    $fail('Choose the subjects from the programs.');
                }
            }],
            'experience' => ['nullable', 'string', 'max:50'],
            'status' => ['sometimes', Rule::in(['Active', 'Inactive', 'On Leave'])],
        ];
    }

    private function messages(): array
    {
        return [
            'subjects.required' => 'Select at least one subject the instructor teaches.',
            'subjects.min' => 'Select at least one subject the instructor teaches.',
            'email.unique' => 'This email already belongs to another account.',
        ];
    }
}
