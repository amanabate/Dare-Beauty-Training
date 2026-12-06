<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\FeePaymentResource;
use App\Models\FeePayment;
use App\Models\Program;
use App\Models\ProgramFee;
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
 * Student fees: the admin sets each program's monthly plan and/or named custom payments
 * (registration fee, kit, exam…); students pay each item by submitting a receipt; the admin
 * confirms or rejects it. Due dates come from FeeSchedule.
 */
class FeeController extends Controller
{
    // ── Admin: plans ─────────────────────────────────────────────────────────────

    /** GET /api/dashboard/fee-plans — every program with its monthly plan and custom payments. */
    public function plans(): JsonResponse
    {
        $students = Student::query()->whereNotNull('program_id')
            ->selectRaw('program_id, count(*) as n')->groupBy('program_id')->pluck('n', 'program_id');

        $data = Program::ordered()->with('customFees')->get()->map(fn (Program $p) => [
            ...FeeSchedule::plan($p),
            'programStatus' => $p->status,
            'duration' => $p->duration,
            'students' => (int) ($students[$p->id] ?? 0),
        ]);

        return response()->json(['data' => $data]);
    }

    /**
     * PUT /api/dashboard/fee-plans/{program} — { monthlyFee, months, dueDay, customFees? }.
     * A null monthlyFee means no monthly payment. customFees, when sent, is the full list of
     * custom payments: [{ id?, name, amount, dueType: "days"|"date", dueDays?, dueDate? }] —
     * items with an id are updated, items without one are added, missing ones are removed
     * (payments already made for a removed item keep its name). Every student's due dates follow.
     */
    public function savePlan(Request $request, Program $program): JsonResponse
    {
        $data = $request->validate([
            'monthlyFee' => ['present', 'nullable', 'integer', 'min:1', 'max:10000000'],
            'months' => ['required', 'integer', 'min:1', 'max:36'],
            'dueDay' => ['required', 'integer', 'min:1', 'max:28'],
            'customFees' => ['sometimes', 'array', 'max:20'],
            'customFees.*.id' => ['nullable', 'integer'],
            'customFees.*.name' => ['required', 'string', 'max:80'],
            'customFees.*.amount' => ['required', 'integer', 'min:1', 'max:10000000'],
            'customFees.*.dueType' => ['required', Rule::in(['days', 'date'])],
            'customFees.*.dueDays' => ['nullable', 'required_if:customFees.*.dueType,days', 'integer', 'min:0', 'max:730'],
            'customFees.*.dueDate' => ['nullable', 'required_if:customFees.*.dueType,date', 'date_format:Y-m-d'],
        ], [
            'monthlyFee.min' => 'The monthly fee must be at least 1 ETB.',
            'dueDay.max' => 'Choose a due day from 1 to 28, so it exists in every month.',
            'customFees.*.name.required' => 'Give every custom payment a name.',
            'customFees.*.amount.required' => 'Enter an amount for every custom payment.',
            'customFees.*.amount.min' => 'A custom payment must be at least 1 ETB.',
            'customFees.*.dueDays.required_if' => 'Say how many days after registration the payment is due.',
            'customFees.*.dueDate.required_if' => 'Choose the date the payment is due.',
        ]);

        $names = array_map(fn ($f) => mb_strtolower(trim($f['name'])), $data['customFees'] ?? []);
        if (count($names) !== count(array_unique($names))) {
            return response()->json(['error' => 'Two custom payments have the same name. Give each one its own name.'], 422);
        }

        DB::transaction(function () use ($program, $data) {
            $program->update([
                'monthly_fee' => $data['monthlyFee'],
                'fee_months' => $data['months'],
                'fee_due_day' => $data['dueDay'],
            ]);

            if (! array_key_exists('customFees', $data)) {
                return;
            }
            $existing = $program->customFees()->get()->keyBy('id');
            $keep = [];
            foreach (array_values($data['customFees']) as $i => $f) {
                $values = [
                    'name' => trim($f['name']),
                    'amount' => $f['amount'],
                    'due_days' => $f['dueType'] === 'days' ? (int) $f['dueDays'] : null,
                    'due_date' => $f['dueType'] === 'date' ? $f['dueDate'] : null,
                    'sort_order' => $i,
                ];
                /** @var ProgramFee|null $fee */
                $fee = isset($f['id']) ? $existing->get($f['id']) : null;
                if ($fee) {
                    $fee->update($values);
                } else {
                    $fee = $program->customFees()->create($values);
                }
                $keep[] = $fee->id;
            }
            // Payments made for a removed fee stay, under the name they were made for.
            ProgramFee::where('program_id', $program->id)->whereNotIn('id', $keep)->delete();
        });

        $program->unsetRelation('customFees');

        // Every student of the program: their balance and fee status follow the new plan at once.
        Student::where('program_id', $program->id)->orWhere('course', $program->name)->get()
            ->each(fn (Student $s) => FeeSchedule::syncStudent($s));

        return response()->json([
            'message' => $program->hasAnyFees() ? 'Payments saved.' : 'Payments removed.',
            'data' => FeeSchedule::plan($program),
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

        $rows = Student::query()->with(['program.customFees', 'feePayments'])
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
                    'hasMonthly' => (bool) ($schedule['plan']['hasMonthly'] ?? false),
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
     * POST /api/student/fees — multipart { month: "2026-07" | feeId: 3, receipt, paymentMethod?, reference?, note? }.
     * month pays a monthly installment, feeId a custom payment. The amount and due date come
     * from the program's setup; the submission date is today.
     */
    public function submit(Request $request): JsonResponse
    {
        $student = $this->ownStudent($request);
        if (! $student) {
            return response()->json(['error' => 'Your account is not linked to a student record yet. Please contact the office.'], 404);
        }

        $data = $request->validate([
            'month' => ['required_without:feeId', 'nullable', 'string', 'regex:/^\d{4}-\d{2}$/'],
            'feeId' => ['required_without:month', 'nullable', 'integer'],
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
            return response()->json(['error' => 'Fees are not set up for your program yet.'], 409);
        }
        $key = ! empty($data['month']) ? $data['month'] : 'fee-'.$data['feeId'];
        $installment = collect($schedule['installments'])->firstWhere('key', $key);
        if (! $installment) {
            return response()->json(['error' => ! empty($data['month'])
                ? 'That month is not part of your payment schedule.'
                : 'That payment is not part of your payment schedule.'], 422);
        }
        $what = $installment['kind'] === 'monthly' ? 'this month' : $installment['name'];
        if (! $installment['canPay']) {
            return response()->json(['error' => $installment['status'] === FeePayment::STATUS_CONFIRMED
                ? ucfirst($what).' is already paid.'
                : 'Your receipt for '.$what.' is already waiting for the admin.'], 409);
        }

        $file = $request->file('receipt');
        $path = $file->storeAs('fee-receipts', 'fee-'.now()->getTimestampMs().'-'.Str::random(8).'.'.$file->extension(), 'local');

        try {
            $payment = DB::transaction(function () use ($student, $schedule, $installment, $data, $path) {
                $old = FeePayment::where('student_id', $student->id)
                    ->when($installment['kind'] === 'monthly',
                        fn ($q) => $q->where('month', $installment['month']),
                        fn ($q) => $q->where('program_fee_id', $installment['feeId']))
                    ->first();
                if ($old?->receipt_path) {
                    Storage::disk('local')->delete($old->receipt_path);
                }
                $values = [
                    'program_id' => $schedule['plan']['programId'],
                    'fee_name' => $installment['name'],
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
                    : FeePayment::create([
                        'student_id' => $student->id,
                        'month' => $installment['month'],
                        'program_fee_id' => $installment['feeId'],
                        ...$values,
                    ]);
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
