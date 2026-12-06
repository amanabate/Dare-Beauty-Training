<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ApplicationResource;
use App\Http\Resources\StudentResource;
use App\Models\Application;
use App\Models\Program;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ApplicationController extends Controller
{
    private const BAD_PHONE = 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).';

    /** GET /api/applications (newest first) */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::in([Application::STATUS_PENDING, Application::STATUS_APPROVED, Application::STATUS_REJECTED])],
        ]);

        $applications = Application::query()
            ->with('program')
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => ApplicationResource::collection($applications)->resolve($request)]);
    }

    /**
     * POST /api/applications — public, multipart, optional "paymentReceipt" file (≤ 5 MB).
     *
     * Enrolling and creating an account are one step: the applicant chooses a password here and
     * an account is made with their phone number (role Applicant). They can sign in to the
     * student portal once an admin approves the application. Someone who already has an
     * Applicant account (an earlier or rejected application) applies again with the same phone
     * number and password.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fullName' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['required', 'string', 'max:40'],
            'password' => ['required', 'string', 'min:6', 'max:255'],
            'programId' => ['required', 'string', 'max:100'],
            'duration' => ['required', 'string', 'max:80'],
            'gender' => ['nullable', Rule::in(['female', 'male', 'other'])],
            'preferredShift' => ['nullable', Rule::in(['morning', 'afternoon', 'weekend'])],
            'educationLevel' => ['nullable', 'string', 'max:100'],
            'message' => ['nullable', 'string', 'max:2000'],
            'paymentMethod' => ['nullable', 'string', 'max:120'],
            'paymentReceipt' => ['nullable', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp,gif,pdf'],
        ], [
            'password.required' => 'Choose a password for your account.',
            'password.min' => 'The password must be at least 6 characters.',
        ]);

        $phoneKey = User::phoneKey($data['phone']);
        if (! $phoneKey || ! User::isEthiopianPhone($data['phone'])) {
            return response()->json(['error' => self::BAD_PHONE], 400);
        }

        $email = filled($data['email'] ?? null) ? strtolower(trim($data['email'])) : null;

        // An existing account may apply again only if it is still an applicant and the password is right.
        $user = User::where('phone_key', $phoneKey)->first();
        if ($user) {
            if ($user->role !== User::ROLE_APPLICANT) {
                return response()->json([
                    'error' => 'This phone number already belongs to an enrolled account. Please sign in instead.',
                ], 409);
            }
            if (! Hash::check($data['password'], $user->password)) {
                return response()->json([
                    'error' => 'An account with this phone number already exists. Enter its password to apply again.',
                ], 409);
            }
            if (Application::where('user_id', $user->id)->where('status', Application::STATUS_PENDING)->exists()) {
                return response()->json([
                    'error' => 'You already have an application waiting for approval.',
                ], 409);
            }
        }
        if ($email && User::where('email', $email)->when($user, fn ($q) => $q->whereKeyNot($user->id))->exists()) {
            return response()->json(['error' => 'An account with this email already exists.'], 409);
        }

        $receiptPath = null;
        if ($file = $request->file('paymentReceipt')) {
            // Private disk: receipts are not publicly downloadable.
            $receiptPath = $file->storeAs(
                'receipts',
                'receipt-'.now()->getTimestampMs().'-'.Str::random(8).'.'.$file->extension(),
                'local',
            );
        }

        try {
            $application = DB::transaction(function () use ($data, $user, $email, $receiptPath) {
                if ($user) {
                    $user->update(array_filter([
                        'full_name' => trim($data['fullName']),
                        'email' => $email ?? $user->email,
                    ], fn ($v) => $v !== null));
                } else {
                    $user = User::create([
                        'full_name' => trim($data['fullName']),
                        'email' => $email,
                        'password' => $data['password'],
                        'role' => User::ROLE_APPLICANT,
                        'phone' => trim($data['phone']),
                    ]);
                }

                return Application::create([
                    'user_id' => $user->id,
                    'full_name' => $data['fullName'],
                    'email' => $email,
                    'phone' => $data['phone'],
                    'program_id' => $data['programId'],
                    'duration' => $data['duration'],
                    'gender' => $data['gender'] ?? null,
                    'preferred_shift' => $data['preferredShift'] ?? null,
                    'education_level' => $data['educationLevel'] ?? null,
                    'message' => $data['message'] ?? null,
                    'payment_receipt_path' => $receiptPath,
                    'payment_method' => $data['paymentMethod'] ?? null,
                ]);
            });
        } catch (\Throwable $e) {
            if ($receiptPath) {
                Storage::disk('local')->delete($receiptPath);
            }
            throw $e;
        }

        return response()->json([
            'message' => 'Application submitted. You can sign in once it is approved.',
            'receiptPath' => $receiptPath,
            'data' => (new ApplicationResource($application->refresh()))->resolve($request),
        ], 201);
    }

    /**
     * PATCH /api/applications/{id}/approve
     *
     * Admits the applicant: creates their student record (once) and turns the account made with
     * the application into a Student account, so they see the student dashboard when they sign
     * in. Older applications without a linked account fall back to matching phone or email.
     */
    public function approve(Request $request, Application $application): JsonResponse
    {
        $student = DB::transaction(function () use ($request, $application) {
            $student = $application->student_id ? Student::find($application->student_id) : null;

            // Approved again after a restore: open the account again.
            if ($student && $student->user_id && ($owner = User::find($student->user_id)) && $owner->role === User::ROLE_APPLICANT) {
                $owner->update(['role' => User::ROLE_STUDENT, 'program_enrolled' => $student->course]);
            }

            if (! $student) {
                $program = Program::find($application->program_id);
                $user = $this->linkedAccount($application) ?? $this->matchingAccount($application);

                $student = Student::create([
                    'user_id' => $user?->id,
                    'name' => $application->full_name,
                    'gender' => $application->gender ? ucfirst($application->gender) : null,
                    'course' => $program?->name ?? $application->program_id,
                    'program_id' => $program?->id,
                    'duration' => $application->duration,
                    'status' => 'Active',
                    'phone' => $application->phone,
                    // Student emails are unique; leave it empty rather than fail on a repeat.
                    'email' => $application->email && ! Student::where('email', $application->email)->exists()
                        ? $application->email : null,
                    'attendance' => 0,
                    'fee_status' => 'Pending',
                    'balance' => $program?->fee ?? 0,
                    'reg_date' => now()->toDateString(),
                ]);

                if ($user && $user->role === User::ROLE_APPLICANT) {
                    $user->update(['role' => User::ROLE_STUDENT, 'program_enrolled' => $student->course]);
                }
            }

            $application->update([
                'status' => Application::STATUS_APPROVED,
                'student_id' => $student->id,
                'user_id' => $application->user_id ?? $student->user_id,
                'rejection_reason' => null,
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ]);

            return $student;
        });

        return response()->json([
            'id' => $application->id,
            'status' => Application::STATUS_APPROVED,
            'message' => 'Application approved. '.$student->name.' is now student '.$student->id.'.',
            'data' => (new ApplicationResource($application->load('program')))->resolve($request),
            'student' => (new StudentResource($student))->resolve($request),
        ]);
    }

    /** PATCH /api/applications/{id}/reject — optional "reason". */
    public function reject(Request $request, Application $application): JsonResponse
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:1000']]);

        $application->update([
            'status' => Application::STATUS_REJECTED,
            'rejection_reason' => $data['reason'] ?? null,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        return response()->json([
            'id' => $application->id,
            'status' => Application::STATUS_REJECTED,
            'message' => 'Application rejected.',
            'data' => (new ApplicationResource($application->load('program')))->resolve($request),
        ]);
    }

    /**
     * PATCH /api/applications/{id}/reopen — "Restore": back to Pending Approval (under review).
     * A student record made by an earlier approval is kept (approving again reuses it), but the
     * account cannot sign in again until the application is approved again.
     */
    public function reopen(Request $request, Application $application): JsonResponse
    {
        DB::transaction(function () use ($application) {
            $application->update([
                'status' => Application::STATUS_PENDING,
                'rejection_reason' => null,
                'reviewed_by' => null,
                'reviewed_at' => null,
            ]);

            $user = $application->user_id ? User::find($application->user_id) : null;
            if ($user && $user->role === User::ROLE_STUDENT) {
                $user->update(['role' => User::ROLE_APPLICANT]);
            }
        });

        return response()->json([
            'id' => $application->id,
            'status' => Application::STATUS_PENDING,
            'message' => 'Application restored to pending.',
            'data' => (new ApplicationResource($application->load('program')))->resolve($request),
        ]);
    }

    /** GET /api/applications/{id}/receipt — the uploaded payment receipt (admins only). */
    public function receipt(Application $application): StreamedResponse|JsonResponse
    {
        $path = $application->payment_receipt_path;
        if (! $path || ! Storage::disk('local')->exists($path)) {
            return response()->json(['error' => 'This application has no receipt.'], 404);
        }

        return Storage::disk('local')->response($path);
    }

    /** The account created with the application, if it is still free to become a student. */
    private function linkedAccount(Application $application): ?User
    {
        $user = $application->user_id ? User::find($application->user_id) : null;

        return $user && $user->hasRole(User::ROLE_APPLICANT, User::ROLE_STUDENT) && ! Student::where('user_id', $user->id)->exists()
            ? $user : null;
    }

    /** The account the applicant made themselves (same phone number or email), if any. */
    private function matchingAccount(Application $application): ?User
    {
        $free = fn ($q) => $q->whereIn('role', [User::ROLE_APPLICANT, User::ROLE_STUDENT])
            ->whereNotIn('id', Student::whereNotNull('user_id')->select('user_id'));

        $key = User::phoneKey($application->phone);
        if ($key && ($user = User::where('phone_key', $key)->where($free)->first())) {
            return $user;
        }

        return $application->email
            ? User::where('email', strtolower($application->email))->where($free)->first()
            : null;
    }
}
