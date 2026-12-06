/**
 * Monthly tuition, from the backend (FeeController). The admin sets each program's plan; due
 * dates are worked out by the server from the plan and the student's registration date.
 */
import { AdmissionsApiError, request } from './admissionsApi';

export type FeePaymentStatus = 'Pending Verification' | 'Confirmed' | 'Rejected';
export type InstallmentStatus = FeePaymentStatus | 'Overdue' | 'Due' | 'Upcoming';

export interface FeePlan {
  programId: string;
  program: string;
  programStatus?: string;
  duration?: string;
  /** ETB per month; null = no plan yet. */
  monthlyFee: number | null;
  months: number;
  /** Day of the month payments are due (1–28). */
  dueDay: number;
  hasPlan: boolean;
  students?: number;
}

export interface Installment {
  number: number;
  month: string;     // "2026-04"
  dueDate: string;   // "2026-04-05"
  amount: number;
  status: InstallmentStatus;
  paymentId: string | null;
  submittedAt: string | null;
  rejectionReason: string | null;
  canPay: boolean;
}

export interface FeeSummary {
  months: number;
  monthsPaid: number;
  total: number;
  paid: number;
  pending: number;
  outstanding: number;
  overdueCount: number;
  nextDueDate: string | null;
  nextAmount: number | null;
}

export interface FeePayment {
  id: string;
  studentId: string;
  studentName: string | null;
  studentPhone: string | null;
  programId: string | null;
  program: string | null;
  month: string;
  dueDate: string;
  amount: number;
  status: FeePaymentStatus;
  hasReceipt: boolean;
  paymentMethod: string | null;
  reference: string | null;
  note: string | null;
  rejectionReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface StudentFeeRow extends FeeSummary {
  studentId: string;
  name: string;
  phone: string | null;
  status: string;
  programId: string | null;
  program: string;
  hasPlan: boolean;
  regDate: string | null;
  installments: Installment[];
}

export interface MyFees {
  studentId: string;
  name: string;
  plan: FeePlan | null;
  installments: Installment[];
  summary: FeeSummary;
  payments: FeePayment[];
}

const q = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : '';
};

// ── Admin ──────────────────────────────────────────────────────────────────────

export async function listFeePlans(): Promise<FeePlan[]> {
  return (await request<{ data: FeePlan[] }>('/api/dashboard/fee-plans')).data;
}

export async function saveFeePlan(programId: string, plan: { monthlyFee: number | null; months: number; dueDay: number }): Promise<FeePlan> {
  return (await request<{ data: FeePlan }>(`/api/dashboard/fee-plans/${encodeURIComponent(programId)}`, {
    method: 'PUT',
    body: JSON.stringify(plan),
  })).data;
}

export async function listFeePayments(programId?: string): Promise<FeePayment[]> {
  return (await request<{ data: FeePayment[] }>(`/api/dashboard/fee-payments${q({ programId })}`)).data;
}

export async function listFeeStudents(programId?: string): Promise<StudentFeeRow[]> {
  return (await request<{ data: StudentFeeRow[] }>(`/api/dashboard/fee-students${q({ programId })}`)).data;
}

export async function reviewFeePayment(id: string, action: 'approve' | 'reject' | 'restore', reason?: string): Promise<FeePayment> {
  return (await request<{ data: FeePayment }>(`/api/dashboard/fee-payments/${encodeURIComponent(id)}/${action}`, {
    method: 'PATCH',
    body: JSON.stringify(reason ? { reason } : {}),
  })).data;
}

// ── Student ────────────────────────────────────────────────────────────────────

export async function getMyFees(): Promise<MyFees> {
  return (await request<{ data: MyFees }>('/api/student/fees')).data;
}

export async function submitFeeReceipt(input: { month: string; receipt: File; paymentMethod?: string; reference?: string; note?: string }): Promise<FeePayment> {
  const form = new FormData();
  Object.entries(input).forEach(([k, v]) => { if (v) form.append(k, v); });
  return (await request<{ data: FeePayment }>('/api/student/fees', { method: 'POST', body: form })).data;
}

/** A receipt as an object URL (private file, so it needs the token). Admin or own (student). */
export async function fetchFeeReceiptUrl(id: string, as: 'admin' | 'student'): Promise<{ url: string; isPdf: boolean }> {
  let token: string | null = null;
  try { token = localStorage.getItem('dare_auth_token'); } catch { /* ignore */ }
  if (!token) throw new AdmissionsApiError('Sign in to see receipts.', 401);
  const path = as === 'admin' ? `/api/dashboard/fee-payments/${encodeURIComponent(id)}/receipt` : `/api/student/fees/${encodeURIComponent(id)}/receipt`;
  let res: Response;
  try {
    res = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new AdmissionsApiError('Cannot reach the server.');
  }
  if (!res.ok) throw new AdmissionsApiError(res.status === 404 ? 'No receipt was uploaded.' : 'Could not load the receipt.', res.status);
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), isPdf: blob.type === 'application/pdf' };
}

// ── Display helpers ────────────────────────────────────────────────────────────

export const birr = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n).toLocaleString('en-US')} ETB`);

/** "2026-04" → "April 2026" */
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

/** "2026-04-05" → "5 Apr 2026" */
export const dateLabel = (d: string | null | undefined) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export const installmentTone: Record<InstallmentStatus, string> = {
  'Confirmed': 'bg-emerald-500/20 text-success',
  'Pending Verification': 'bg-sky-500/20 text-sky-500',
  'Rejected': 'bg-red-500/20 text-danger',
  'Overdue': 'bg-red-500/20 text-danger',
  'Due': 'bg-amber-500/20 text-warning',
  'Upcoming': 'bg-hover text-[var(--text-muted)]',
};

/** Due dates a student registering on `from` would get under this plan (same rule as the server). */
export function previewDueDates(dueDay: number, months: number, from = new Date()): string[] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let first = new Date(start.getFullYear(), start.getMonth(), dueDay);
  if (first < start) first = new Date(start.getFullYear(), start.getMonth() + 1, dueDay);
  return Array.from({ length: Math.max(0, Math.min(months, 36)) }, (_, i) => {
    const d = new Date(first.getFullYear(), first.getMonth() + i, dueDay);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  });
}
