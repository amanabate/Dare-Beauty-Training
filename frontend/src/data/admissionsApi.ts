/**
 * Applications, students and new accounts, from the backend.
 *
 * Applicants submit the Enrollment Application from their own phone or computer, so the
 * admin can only see it if it goes to the server: everything here talks to /api.
 */

export class AdmissionsApiError extends Error {
  constructor(message: string, public status = 0, public fieldErrors: Record<string, string[]> = {}) {
    super(message);
  }
}

const TOKEN_KEY = 'dare_auth_token';

export function hasServerSession(): boolean {
  try { return !!localStorage.getItem(TOKEN_KEY); } catch { return false; }
}

function token(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (auth) {
    const t = token();
    if (!t) throw new AdmissionsApiError("You're using an offline demo sign-in. Sign out and sign in with your admin account to see real applications.", 401);
    headers.Authorization = `Bearer ${t}`;
  }
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new AdmissionsApiError('Cannot reach the server. Check your connection and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      res.status === 401 ? 'Your session has expired. Please sign out and sign in again.'
      : res.status === 403 ? 'Only admins can do this.'
      : res.status === 429 ? 'Too many attempts. Please wait a minute and try again.'
      : res.status >= 500 ? 'The server had a problem. Please try again in a moment.'
      : body.error || body.message || `Request failed (${res.status}).`;
    throw new AdmissionsApiError(message, res.status, body.errors || {});
  }
  return body as T;
}

// ── Applications ────────────────────────────────────────────────────────────────

export type ApiApplicationStatus = 'Pending Approval' | 'Approved' | 'Rejected';

export interface ApiApplication {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  programId: string;
  program: string;
  duration: string;
  gender: string | null;
  preferredShift: string | null;
  educationLevel: string | null;
  message: string | null;
  hasReceipt: boolean;
  paymentMethod: string | null;
  status: ApiApplicationStatus;
  studentId: string | null;
  rejectionReason: string | null;
  date: string;
}

export interface ApplicationSubmission {
  fullName: string;
  phone: string;
  email?: string;
  programId: string;
  duration: string;
  gender?: string;
  educationLevel?: string;
  message?: string;
  paymentMethod?: string;
  paymentReceipt?: File | null;
}

/** Public: the Enrollment Application form. */
export async function submitApplication(input: ApplicationSubmission): Promise<ApiApplication> {
  const form = new FormData();
  Object.entries(input).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    form.append(key, value instanceof File ? value : String(value));
  });
  const body = await request<{ data: ApiApplication }>('/api/applications', { method: 'POST', body: form }, false);
  return body.data;
}

export async function listApplications(): Promise<ApiApplication[]> {
  return (await request<{ data: ApiApplication[] }>('/api/applications')).data;
}

export async function approveApplication(id: string): Promise<{ application: ApiApplication; student: ApiStudent }> {
  const body = await request<{ data: ApiApplication; student: ApiStudent }>(`/api/applications/${encodeURIComponent(id)}/approve`, { method: 'PATCH' });
  return { application: body.data, student: body.student };
}

export async function rejectApplication(id: string, reason: string): Promise<ApiApplication> {
  return (await request<{ data: ApiApplication }>(`/api/applications/${encodeURIComponent(id)}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  })).data;
}

export async function reopenApplication(id: string): Promise<ApiApplication> {
  return (await request<{ data: ApiApplication }>(`/api/applications/${encodeURIComponent(id)}/reopen`, { method: 'PATCH' })).data;
}

/** The uploaded receipt as an object URL (the file is private, so it needs the admin token). */
export async function fetchReceiptUrl(id: string): Promise<{ url: string; isPdf: boolean }> {
  const t = token();
  if (!t) throw new AdmissionsApiError('Sign in with your admin account to see receipts.', 401);
  let res: Response;
  try {
    res = await fetch(`/api/applications/${encodeURIComponent(id)}/receipt`, { headers: { Authorization: `Bearer ${t}` } });
  } catch {
    throw new AdmissionsApiError('Cannot reach the server.');
  }
  if (!res.ok) throw new AdmissionsApiError(res.status === 404 ? 'No receipt was uploaded.' : 'Could not load the receipt.', res.status);
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), isPdf: blob.type === 'application/pdf' };
}

// ── Students ───────────────────────────────────────────────────────────────────

export interface ApiStudent {
  id: string;
  userId: string | null;
  name: string;
  gender: string | null;
  course: string;
  duration: string;
  status: string;
  phone: string | null;
  email: string | null;
  attendance: number;
  feeStatus: string;
  balance: number;
  competency: string | null;
  regDate: string;
}

export interface StudentInput {
  name: string;
  gender?: string;
  course: string;
  duration: string;
  phone?: string;
  email?: string;
  balance?: number;
  status?: string;
  feeStatus?: string;
  attendance?: number;
  competency?: string;
}

export async function listStudents(): Promise<ApiStudent[]> {
  return (await request<{ data: ApiStudent[] }>('/api/dashboard/students')).data;
}

export async function createStudent(input: StudentInput): Promise<ApiStudent> {
  return (await request<{ data: ApiStudent }>('/api/dashboard/students', { method: 'POST', body: JSON.stringify(input) })).data;
}

export async function deleteStudent(id: string): Promise<void> {
  await request(`/api/dashboard/students/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ── Accounts made on the Create Account page, not students yet ──────────────────

export interface ApplicantAccount {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  joinedDate: string | null;
  applicationId: string | null;
  applicationStatus: ApiApplicationStatus | null;
}

export async function listApplicantAccounts(): Promise<ApplicantAccount[]> {
  return (await request<{ data: ApplicantAccount[] }>('/api/dashboard/accounts')).data;
}

/** "2,500 ETB" → 2500 */
export const parseBirr = (text: string): number => Number(String(text).replace(/[^\d.]/g, '')) || 0;
export const formatBirr = (n: number): string => `${Math.round(n).toLocaleString('en-US')} ETB`;
