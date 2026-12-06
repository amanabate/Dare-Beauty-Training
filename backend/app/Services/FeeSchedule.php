<?php

namespace App\Services;

use App\Models\FeePayment;
use App\Models\Program;
use App\Models\ProgramFee;
use App\Models\Student;
use Illuminate\Support\Carbon;

/**
 * Everything a student has to pay, worked out from their program's setup — nothing to type:
 *
 *  - monthly tuition (if the program has a monthly plan): how many months is the student's own
 *    duration ("6 Months"), else the plan's default; the first due date is the plan's due day in
 *    the month they registered, or the next month if they registered after that day; then the
 *    same day every following month;
 *  - custom payments the admin named ("Registration fee", "Kit & materials"…): each due a set
 *    number of days after registration, or on a fixed date;
 *  - each item's status: Confirmed / Pending Verification / Rejected from what they submitted,
 *    otherwise Overdue (due date passed), Due (the next one to pay) or Upcoming.
 *
 * Items are listed by due date. A monthly item's key is its month ("2026-07"); a custom one's
 * is "fee-{id}".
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

        if (! $program || ! $program->hasAnyFees()) {
            return ['plan' => self::plan($program, null), 'installments' => [], 'summary' => self::summary([])];
        }

        $registered = Carbon::parse($student->reg_date ?? $student->created_at ?? $today)->startOfDay();
        $payments = $student->feePayments()->get();
        $byMonth = $payments->whereNotNull('month')->keyBy('month');
        $byFee = $payments->whereNotNull('program_fee_id')->keyBy('program_fee_id');
        $items = [];

        // Monthly tuition
        $count = $program->hasFeePlan() ? self::monthCount($student, $program) : 0;
        if ($count) {
            $first = $registered->copy()->day($program->fee_due_day);
            if ($first->lt($registered)) {
                $first = $registered->copy()->startOfMonth()->addMonthNoOverflow()->day($program->fee_due_day);
            }
            for ($i = 0; $i < $count; $i++) {
                $due = $first->copy()->startOfMonth()->addMonthsNoOverflow($i)->day($program->fee_due_day);
                $month = $due->format('Y-m');
                $items[] = self::item($byMonth->get($month), $due, $program->monthly_fee, [
                    'kind' => 'monthly',
                    'key' => $month,
                    'number' => $i + 1,
                    'month' => $month,
                    'feeId' => null,
                    'name' => null,
                ]);
            }
        }

        // Custom payments
        foreach ($program->customFees as $fee) {
            /** @var ProgramFee $fee */
            $items[] = self::item($byFee->get($fee->id), $fee->dueFor($registered), $fee->amount, [
                'kind' => 'custom',
                'key' => 'fee-'.$fee->id,
                'number' => null,
                'month' => null,
                'feeId' => $fee->id,
                'name' => $fee->name,
            ]);
        }

        // By due date (stable, so on the same day a custom fee keeps its place after the month).
        usort($items, fn ($a, $b) => strcmp($a['dueDate'], $b['dueDate']));

        $nextMarked = false;
        foreach ($items as &$item) {
            if ($item['status'] !== null) {
                continue;
            }
            if ($item['dueDate'] < $today->toDateString()) {
                $item['status'] = self::OVERDUE;
            } elseif (! $nextMarked) {
                $item['status'] = self::DUE;
                $nextMarked = true;
            } else {
                $item['status'] = self::UPCOMING;
            }
        }
        unset($item);

        return [
            'plan' => self::plan($program, $count ?: null),
            'installments' => $items,
            'summary' => self::summary($items),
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

    /** The program's setup as the API shows it (admin list and the student's own view). */
    public static function plan(?Program $program, ?int $months = null): ?array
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
            'hasMonthly' => $program->hasFeePlan(),
            'customFees' => $program->customFees->map(fn (ProgramFee $f) => $f->toApi())->values()->all(),
            // Anything to pay at all: a monthly plan or custom payments.
            'hasPlan' => $program->hasAnyFees(),
        ];
    }

    private static function item(?FeePayment $payment, Carbon $due, int $amount, array $what): array
    {
        return [
            ...$what,
            'dueDate' => $due->toDateString(),
            'amount' => $payment?->amount ?? $amount,
            'status' => $payment?->status, // the rest are filled in once items are in date order
            'paymentId' => $payment?->id,
            'submittedAt' => $payment?->submitted_at?->toIso8601String(),
            'rejectionReason' => $payment?->rejection_reason,
            // Payable unless already confirmed or waiting for the admin.
            'canPay' => ! $payment || $payment->status === FeePayment::STATUS_REJECTED,
        ];
    }

    private static function summary(array $items): array
    {
        $sum = fn (callable $keep) => array_sum(array_map(fn ($i) => $i['amount'], array_filter($items, $keep)));
        $confirmed = fn ($i) => $i['status'] === FeePayment::STATUS_CONFIRMED;
        $monthly = array_filter($items, fn ($i) => $i['kind'] === 'monthly');
        $total = $sum(fn () => true);
        $paid = $sum($confirmed);
        $next = collect($items)->first(fn ($i) => $i['canPay']);

        return [
            'months' => count($monthly),
            'monthsPaid' => count(array_filter($monthly, $confirmed)),
            'items' => count($items),
            'itemsPaid' => count(array_filter($items, $confirmed)),
            'total' => $total,
            'paid' => $paid,
            'pending' => $sum(fn ($i) => $i['status'] === FeePayment::STATUS_PENDING),
            'outstanding' => $total - $paid,
            'overdueCount' => count(array_filter($items, fn ($i) => $i['status'] === self::OVERDUE)),
            'nextDueDate' => $next['dueDate'] ?? null,
            'nextAmount' => $next['amount'] ?? null,
            'nextName' => $next ? ($next['name'] ?? null) : null,
        ];
    }
}
