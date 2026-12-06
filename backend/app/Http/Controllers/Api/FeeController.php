<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\FeePaymentResource;
use App\Models\FeePayment;
use App\Models\Program;
use App\Models\Student;
use App\Models\User;
use App\Services\FeeSchedule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Monthly tuition: the admin sets each program's plan; students pay month by month by
 * submitting a receipt; the admin confirms or rejects it. Due dates come from FeeSchedule.
 */
class FeeController extends Controller
{
    // ── Admin: plans ─────────────────────────────────────────────────────────────

    /** GET /api/dashboard/fee-plans — every program with its monthly plan (or none yet). */
    public function plans(): JsonResponse
    {
        $students = Student::query()->whereNotNull('program_id')
            ->selectRaw('program_id, count(*) as n')->groupBy('program_id')->pluck('n', 'program_id');

        $data = Program::ordered()->get()->map(fn (Program $p) => [
            'programId' => $p->id,
            'program' => $p->name,
            'programStatus' => $p->status,
            'duration' => $p->duration,
            'monthlyFee' => $p->monthly_fee,
            'months' => $p->fee_months,
            'dueDay' => $p->fee_due_day,
            'hasPlan' => $p->hasFeePlan(),
            'students' => (int) ($students[$p->id] ?? 0),
        ]);

        return response()->json(['data' => $data]);
    }

    /**
     * PUT /api/dashboard/fee-plans/{program} — { monthlyFee, months, dueDay }.
     * A null monthlyFee removes the plan. Due dates of every student follow automatically.
     */
    public function savePlan(Request $request, Program $program): JsonResponse
    {
        $data = $request->validate([
            'monthlyFee' => ['present', 'nullable', 'integer', 'min:1', 'max:10000000'],
            'months' => ['required', 'integer', 'min:1', 'max:36'],
            'dueDay' => ['required', 'integer', 'min:1', 'max:28'],
        ], [
            'monthlyFee.min' => 'The monthly fee must be at least 1 ETB.',
            'dueDay.max' => 'Choose a due day from 1 to 28, so it exists in every month.',
        ]);

        $program->update([
            'monthly_fee' => $data['monthlyFee'],
            'fee_months' => $data['months'],
            'fee_due_day' => $data['dueDay'],
        ]);

        return response()->json([
            'message' => $program->hasFeePlan() ? 'Monthly plan saved.' : 'Monthly plan removed.',
            'data' => [
                'programId' => $program->id,
                'program' => $program->name,
                'monthlyFee' => $program->monthly_fee,
                'months' => $program->fee_months,
                'dueDay' => $program->fee_due_day,
                'hasPlan' => $program->hasFeePlan(),
            ],
        ]);
    }

    // ── Admin: payments and students ─────────────────────────────────────────────

    /** GET /api/dashboard/fee-payments?programId=&status= — submitted payments, newest first. */
    public function payments(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'programId' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => ['sometimes', 'nullable', Rule::in([FeePayment::STATUS_PENDING, FeePayment::STATUS_CONFIRMED, FeePayment::STATUS_REJECTED])],
        ]);

        $payments = FeePayment::query()->with(['student', 'program'])
            ->when($filters['programId'] ?? null, fn ($q, $v) => $q->where('program_id', $v))
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->orderByDesc('submitted_at')->orderByDesc('id')
            ->get();

        return response()->json(['data' => FeePaymentResource::collection($payments)->resolve($request)]);
    }

    /** GET /api/dashboard/fee-students?programId= — each student's progress through their months. */
    public function students(Request $request): JsonResponse
    {
        $programId = $request->validate(['programId' => ['sometimes', 'nullable', 'string', 'max:100']])['programId'] ?? null;

        $rows = Student::query()->with(['program', 'feePayments'])
            ->when($programId, fn ($q, $v) => $q->where('program_id', $v))
            ->orderBy('name')
            ->get()
            ->map(function (Student $s) {
                $schedule = FeeSchedule::for($s);

                return [
                    'studentId' => $s->id,
                    'name' => $s->name,
                    'phone' => $s->phone,
                    'status' => $s->status,
                    'programId' => $schedule['plan']['programId'] ?? null,
                    'program' => $schedule['plan']['program'] ?? $s->course,
                    'hasPlan' => (bool) ($schedule['plan']['hasPlan'] ?? false),
                    'regDate' => $s->reg_date?->toDateString(),
                    'installments' => $schedule['installments'],
                    ...$schedule['summary'],
                ];
            });

        return response()->json(['data' => $rows->values()]);
    }

    /** PATCH /api/dashboard/fee-payments/{id}/approve */
    public function approve(Request $request, FeePayment $feePayment): JsonResponse
    {
        return $this->review($request, $feePayment, FeePayment::STATUS_CONFIRMED, null);
    }

    /** PATCH /api/dashboard/fee-payments/{id}/reject — optional "reason"; the student can submit again. */
    public function reject(Request $request, FeePayment $feePayment): JsonResponse
    {
        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:1000']])['reason'] ?? null;

        return $this->review($request, $feePayment, FeePayment::STATUS_REJECTED, $reason ?: 'No reason given.');
    }

    /** PATCH /api/dashboard/fee-payments/{id}/restore — back to Pending Verification. */
    public function restore(Request $request, FeePayment $feePayment): JsonResponse
    {
        return $this->review($request, $feePayment, FeePayment::STATUS_PENDING, null);
    }

    /** GET /api/dashboard/fee-payments/{id}/receipt (admins) */
    public function receipt(FeePayment $feePayment): StreamedResponse|JsonResponse
    {
        return $this->streamReceipt($feePayment);
    }

    // ── Student ─────────────────────────────────────────────────────────────────

    /** GET /api/student/fees — the signed-in student's plan, months and totals. */
    public function mine(Request $request): JsonResponse
    {
        $student = $this->ownStudent($request);
        if (! $student) {
            return response()->json(['error' => 'Your account is not linked to a student record yet. Please contact the office.'], 404);
        }

        return response()->json(['data' => [
            'studentId' => $student->id,
            'name' => $student->name,
            ...FeeSchedule::for($student),
            'payments' => FeePaymentResource::collection($student->feePayments()->with('program')->orderByDesc('submitted_at')->get())->resolve($request),
        ]]);
    }

    /**
     * POST /api/student/fees — multipart { month: "2026-07", receipt, paymentMethod?, reference?, note? }.
     * The amount and due date come from the plan; the submission date is today.
     */
    public function submit(Request $request): JsonResponse
    {
        $student = $this->ownStudent($request);
        if (! $student) {
            return response()->json(['error' => 'Your account is not linked to a student record yet. Please contact the office.'], 404);
        }

        $data = $request->validate([
            'month' => ['required', 'string', 'regex:/^\d{4}-\d{2}$/'],
            'receipt' => ['required', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp,pdf'],
            'paymentMethod' => ['nullable', 'string', 'max:120'],
            'reference' => ['nullable', 'string', 'max:120'],
            'note' => ['nullable', 'string', 'max:1000'],
        ], [
            'receipt.required' => 'Upload a screenshot or photo of your payment receipt.',
            'receipt.max' => 'The receipt must be 5 MB or smaller.',
            'receipt.mimes' => 'The receipt must be a photo (JPG, PNG, WebP) or a PDF.',
        ]);

        $schedule = FeeSchedule::for($student);
        if (! $schedule['installments']) {
            return response()->json(['error' => 'Monthly fees are not set up for your program yet.'], 409);
        }
        $installment = collect($schedule['installments'])->firstWhere('month', $data['month']);
        if (! $installment) {
            return response()->json(['error' => 'That month is not part of your payment schedule.'], 422);
        }
        if (! $installment['canPay']) {
            return response()->json(['error' => $installment['status'] === FeePayment::STATUS_CONFIRMED
                ? 'This month is already paid.'
                : 'Your receipt for this month is already waiting for the admin.'], 409);
        }

        $file = $request->file('receipt');
        $path = $file->storeAs('fee-receipts', 'fee-'.now()->getTimestampMs().'-'.Str::random(8).'.'.$file->extension(), 'local');

        try {
            $payment = DB::transaction(function () use ($student, $schedule, $installment, $data, $path) {
                $old = FeePayment::where('student_id', $student->id)->where('month', $installment['month'])->first();
                if ($old?->receipt_path) {
                    Storage::disk('local')->delete($old->receipt_path);
                }
                $values = [
                    'program_id' => $schedule['plan']['programId'],
                    'due_date' => $installment['dueDate'],
                    'amount' => $installment['amount'],
                    'status' => FeePayment::STATUS_PENDING,
                    'receipt_path' => $path,
                    'payment_method' => $data['paymentMethod'] ?? null,
                    'reference' => $data['reference'] ?? null,
                    'note' => $data['note'] ?? null,
                    'rejection_reason' => null,
                    'submitted_at' => now(),
                    'reviewed_by' => null,
                    'reviewed_at' => null,
                ];

                return $old
                    ? tap($old)->update($values)
                    : FeePayment::create(['student_id' => $student->id, 'month' => $installment['month'], ...$values]);
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }

        return response()->json([
            'message' => 'Receipt submitted. The admin will check it.',
            'data' => (new FeePaymentResource($payment->load(['student', 'program'])))->resolve($request),
        ], 201);
    }

    /** GET /api/student/fees/{id}/receipt — a student's own receipt. */
    public function myReceipt(Request $request, FeePayment $feePayment): StreamedResponse|JsonResponse
    {
        if ($feePayment->student_id !== $this->ownStudent($request)?->id) {
            return response()->json(['error' => 'You do not have permission to perform this action.'], 403);
        }

        return $this->streamReceipt($feePayment);
    }

    // ── Helpers ─────────────────────────────────────────────────────────────────

    private function review(Request $request, FeePayment $payment, string $status, ?string $reason): JsonResponse
    {
        DB::transaction(function () use ($request, $payment, $status, $reason) {
            $payment->update([
                'status' => $status,
                'rejection_reason' => $reason,
                'reviewed_by' => $status === FeePayment::STATUS_PENDING ? null : $request->user()->id,
                'reviewed_at' => $status === FeePayment::STATUS_PENDING ? null : now(),
            ]);
            FeeSchedule::syncStudent($payment->student);
        });

        $messages = [
            FeePayment::STATUS_CONFIRMED => 'Payment confirmed.',
            FeePayment::STATUS_REJECTED => 'Payment rejected. The student can submit a new receipt.',
            FeePayment::STATUS_PENDING => 'Payment restored to pending.',
        ];

        return response()->json([
            'message' => $messages[$status],
            'data' => (new FeePaymentResource($payment->load(['student', 'program'])))->resolve($request),
        ]);
    }

    private function streamReceipt(FeePayment $payment): StreamedResponse|JsonResponse
    {
        if (! $payment->receipt_path || ! Storage::disk('local')->exists($payment->receipt_path)) {
            return response()->json(['error' => 'This payment has no receipt.'], 404);
        }

        return Storage::disk('local')->response($payment->receipt_path);
    }

    private function ownStudent(Request $request): ?Student
    {
        /** @var User $user */
        $user = $request->user();

        return Student::where('user_id', $user->id)->first();
    }
}
