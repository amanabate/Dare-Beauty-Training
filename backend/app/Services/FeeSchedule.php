<?php

namespace App\Services;

use App\Models\FeePayment;
use App\Models\Program;
use App\Models\Student;
use Illuminate\Support\Carbon;

/**
 * A student's monthly tuition schedule, worked out from their program's plan — nothing to type:
 *
 *  - how many months: the student's own duration ("6 Months"), else the plan's default;
 *  - the first due date: the plan's due day in the month they registered, or the next month if
 *    they registered after that day; then the same day every following month;
 *  - each month's status: Confirmed / Pending Verification / Rejected from what they submitted,
 *    otherwise Overdue (due date passed), Due (the next one to pay) or Upcoming.
 */
class FeeSchedule
{
    public const OVERDUE = 'Overdue';

    public const DUE = 'Due';

    public const UPCOMING = 'Upcoming';

    /** The program whose plan applies to this student. */
    public static function programFor(Student $student): ?Program
    {
        return $student->program ?? Program::matchCourse($student->course);
    }

    public static function monthCount(Student $student, Program $program): int
    {
        if (preg_match('/(\d{1,2})\s*month/i', (string) $student->duration, $m) && (int) $m[1] > 0) {
            return min((int) $m[1], 36);
        }

        return max(1, $program->fee_months);
    }

    /**
     * @return array{plan: ?array, installments: list<array>, summary: array}
     */
    public static function for(Student $student, ?Carbon $today = null): array
    {
        $today = ($today ?? now())->copy()->startOfDay();
        $program = self::programFor($student);

        if (! $program || ! $program->hasFeePlan()) {
            return ['plan' => self::plan($program, null), 'installments' => [], 'summary' => self::summary([])];
        }

        $count = self::monthCount($student, $program);
        $start = Carbon::parse($student->reg_date ?? $student->created_at ?? $today)->startOfDay();
        $first = $start->copy()->day($program->fee_due_day);
        if ($first->lt($start)) {
            $first = $start->copy()->startOfMonth()->addMonthNoOverflow()->day($program->fee_due_day);
        }

        $payments = $student->feePayments()->get()->keyBy('month');
        $installments = [];
        $nextMarked = false;

        for ($i = 0; $i < $count; $i++) {
            $due = $first->copy()->startOfMonth()->addMonthsNoOverflow($i)->day($program->fee_due_day);
            $month = $due->format('Y-m');
            /** @var FeePayment|null $payment */
            $payment = $payments->get($month);

            if ($payment) {
                $status = $payment->status;
            } elseif ($due->lt($today)) {
                $status = self::OVERDUE;
            } elseif (! $nextMarked) {
                $status = self::DUE;
                $nextMarked = true;
            } else {
                $status = self::UPCOMING;
            }

            $installments[] = [
                'number' => $i + 1,
                'month' => $month,
                'dueDate' => $due->toDateString(),
                'amount' => $payment?->amount ?? $program->monthly_fee,
                'status' => $status,
                'paymentId' => $payment?->id,
                'submittedAt' => $payment?->submitted_at?->toIso8601String(),
                'rejectionReason' => $payment?->rejection_reason,
                // A month can be paid unless it is already confirmed or waiting for the admin.
                'canPay' => ! $payment || $payment->status === FeePayment::STATUS_REJECTED,
            ];
        }

        return [
            'plan' => self::plan($program, $count),
            'installments' => $installments,
            'summary' => self::summary($installments),
        ];
    }

    /** Keeps the student's fee status and outstanding balance (shown in Students) in step. */
    public static function syncStudent(Student $student): void
    {
        $schedule = self::for($student);
        if (! $schedule['installments']) {
            return;
        }
        $s = $schedule['summary'];
        $student->update([
            'balance' => $s['outstanding'],
            'fee_status' => match (true) {
                $s['outstanding'] === 0 => 'Paid',
                $s['overdueCount'] > 0 => 'Overdue',
                $s['paid'] > 0 => 'Partial',
                default => 'Pending',
            },
        ]);
    }

    private static function plan(?Program $program, ?int $months): ?array
    {
        if (! $program) {
            return null;
        }

        return [
            'programId' => $program->id,
            'program' => $program->name,
            'monthlyFee' => $program->monthly_fee,
            'months' => $months ?? $program->fee_months,
            'dueDay' => $program->fee_due_day,
            'hasPlan' => $program->hasFeePlan(),
        ];
    }

    private static function summary(array $installments): array
    {
        $sum = fn (callable $keep) => array_sum(array_map(fn ($i) => $i['amount'], array_filter($installments, $keep)));
        $total = $sum(fn () => true);
        $paid = $sum(fn ($i) => $i['status'] === FeePayment::STATUS_CONFIRMED);
        $next = collect($installments)->first(fn ($i) => $i['canPay']);

        return [
            'months' => count($installments),
            'monthsPaid' => count(array_filter($installments, fn ($i) => $i['status'] === FeePayment::STATUS_CONFIRMED)),
            'total' => $total,
            'paid' => $paid,
            'pending' => $sum(fn ($i) => $i['status'] === FeePayment::STATUS_PENDING),
            'outstanding' => $total - $paid,
            'overdueCount' => count(array_filter($installments, fn ($i) => $i['status'] === self::OVERDUE)),
            'nextDueDate' => $next['dueDate'] ?? null,
            'nextAmount' => $next['amount'] ?? null,
        ];
    }
}
