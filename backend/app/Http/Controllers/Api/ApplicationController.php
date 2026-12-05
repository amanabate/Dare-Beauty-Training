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
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ApplicationController extends Controller
{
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

    /** POST /api/applications — public, multipart, optional "paymentReceipt" file (≤ 5 MB). */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fullName' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['required', 'string', 'max:40'],
            'programId' => ['required', 'string', 'max:100'],
            'duration' => ['required', 'string', 'max:80'],
            'gender' => ['nullable', Rule::in(['female', 'male', 'other'])],
            'preferredShift' => ['nullable', Rule::in(['morning', 'afternoon', 'weekend'])],
            'educationLevel' => ['nullable', 'string', 'max:100'],
            'message' => ['nullable', 'string', 'max:2000'],
            'paymentMethod' => ['nullable', 'string', 'max:120'],
            'paymentReceipt' => ['nullable', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp,gif,pdf'],
        ]);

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
            $application = DB::transaction(fn () => Application::create([
                'full_name' => $data['fullName'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'],
                'program_id' => $data['programId'],
                'duration' => $data['duration'],
                'gender' => $data['gender'] ?? null,
                'preferred_shift' => $data['preferredShift'] ?? null,
                'education_level' => $data['educationLevel'] ?? null,
                'message' => $data['message'] ?? null,
                'payment_receipt_path' => $receiptPath,
                'payment_method' => $data['paymentMethod'] ?? null,
            ]));
        } catch (\Throwable $e) {
            if ($receiptPath) {
                Storage::disk('local')->delete($receiptPath);
            }
            throw $e;
        }

        return response()->json([
            'message' => 'Application submitted.',
            'receiptPath' => $receiptPath,
            'data' => (new ApplicationResource($application->refresh()))->resolve($request),
        ], 201);
    }

    /**
     * PATCH /api/applications/{id}/approve
     *
     * Admits the applicant: creates their student record (once) and, if they made an account
     * with the same phone number or email, links it and turns it into a Student account so
     * they see the student dashboard when they sign in.
     */
    public function approve(Request $request, Application $application): JsonResponse
    {
        $student = DB::transaction(function () use ($request, $application) {
            $student = $application->student_id ? Student::find($application->student_id) : null;

            if (! $student) {
                $program = Program::find($application->program_id);
                $user = $this->matchingAccount($application);

                $student = Student::create([
                    'user_id' => $user?->id,
                    'name' => $application->full_name,
                    'gender' => $application->gender ? ucfirst($application->gender) : null,
                    'course' => $program?->name ?? $application->program_id,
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
     * PATCH /api/applications/{id}/reopen — back to Pending Approval. A student record made by an
     * earlier approval is kept (approving again reuses it).
     */
    public function reopen(Request $request, Application $application): JsonResponse
    {
        $application->update([
            'status' => Application::STATUS_PENDING,
            'rejection_reason' => null,
            'reviewed_by' => null,
            'reviewed_at' => null,
        ]);

        return response()->json([
            'id' => $application->id,
            'status' => Application::STATUS_PENDING,
            'message' => 'Application moved back to pending.',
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
