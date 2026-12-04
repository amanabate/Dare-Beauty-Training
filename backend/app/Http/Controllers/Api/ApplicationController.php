<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ApplicationResource;
use App\Models\Application;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ApplicationController extends Controller
{
    /** GET /api/applications (newest first) */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::in([Application::STATUS_PENDING, Application::STATUS_APPROVED, Application::STATUS_REJECTED])],
        ]);

        $applications = Application::query()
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
            'duration' => ['required', 'string', 'max:30'],
            'gender' => ['nullable', Rule::in(['female', 'male', 'other'])],
            'preferredShift' => ['nullable', Rule::in(['morning', 'afternoon', 'weekend'])],
            'educationLevel' => ['nullable', 'string', 'max:100'],
            'message' => ['nullable', 'string', 'max:2000'],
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

    /** PATCH /api/applications/{id}/approve */
    public function approve(Request $request, Application $application): JsonResponse
    {
        return $this->review($request, $application, Application::STATUS_APPROVED);
    }

    /** PATCH /api/applications/{id}/reject */
    public function reject(Request $request, Application $application): JsonResponse
    {
        return $this->review($request, $application, Application::STATUS_REJECTED);
    }

    private function review(Request $request, Application $application, string $status): JsonResponse
    {
        $application->update([
            'status' => $status,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        return response()->json([
            'id' => $application->id,
            'status' => $status,
            'message' => 'Application '.strtolower($status).'.',
            'data' => (new ApplicationResource($application))->resolve($request),
        ]);
    }
}
