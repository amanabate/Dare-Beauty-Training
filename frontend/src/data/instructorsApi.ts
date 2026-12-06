/**
 * Instructors on the server, and the one-time sign-in links that let a newly registered
 * instructor create their own password (InstructorController, InviteController).
 */
import { AdmissionsApiError, request } from './admissionsApi';
import type { UserAccount } from '../types';

export type InstructorAccount = 'none' | 'invited' | 'active';

export interface ApiInstructor {
  id: string;
  userId: string | null;
  name: string;
  course: string;
  subjects: string[];
  phone: string | null;
  experience: string | null;
  rating: number | null;
  activeStudents?: number;
  status: 'Active' | 'Inactive' | 'On Leave';
  /** Sign-in account: none yet, invited (link sent, no password yet) or active. */
  account: InstructorAccount;
}

export interface InstructorInput {
  name: string;
  phone: string;
  email?: string;
  subjects: string[];
  experience?: string;
  status?: string;
}

export interface InviteLink {
  /** The secret part of the link; shown only when the link is made. */
  token: string;
  expiresAt: string;
}

export const listInstructors = async () => (await request<{ data: ApiInstructor[] }>('/api/dashboard/instructors')).data;

export const createInstructor = (input: InstructorInput) =>
  request<{ message: string; data: ApiInstructor; invite: InviteLink }>('/api/dashboard/instructors', { method: 'POST', body: JSON.stringify(input) });

export const updateInstructor = async (id: string, input: Partial<InstructorInput>) =>
  (await request<{ data: ApiInstructor }>(`/api/dashboard/instructors/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) })).data;

export const deleteInstructor = (id: string) =>
  request(`/api/dashboard/instructors/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** A new sign-in link for the instructor (makes their account if they have none). */
export const sendInstructorInvite = (id: string) =>
  request<{ message: string; data: ApiInstructor; invite: InviteLink }>(`/api/dashboard/instructors/${encodeURIComponent(id)}/invite`, { method: 'POST', body: '{}' });

/** The full link the instructor opens. */
export const inviteUrl = (token: string) => `${window.location.origin}/invite/${encodeURIComponent(token)}`;

// ── The invite page (public) ───────────────────────────────────────────────────

export interface InviteDetails {
  name: string;
  role: UserAccount['role'];
  phone: string | null;
  email: string | null;
  expiresAt: string;
}

export class InviteError extends Error {
  constructor(message: string, public reason: 'invalid' | 'used' | 'replaced' | 'expired' | 'network' | 'other', public fieldErrors: Record<string, string[]> = {}) {
    super(message);
  }
}

async function publicCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json' } });
  } catch {
    throw new InviteError('Cannot reach the server. Check your internet connection and try again.', 'network');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = ['invalid', 'used', 'replaced', 'expired'].includes(body.reason) ? body.reason : 'other';
    const message = res.status === 429 ? 'Too many attempts. Wait a minute and try again.'
      : res.status >= 500 ? 'The server had a problem. Please try again in a moment.'
      : body.error || body.message || 'Something went wrong.';
    throw new InviteError(message, reason, body.errors ?? {});
  }
  return body as T;
}

export const getInvite = async (token: string) =>
  (await publicCall<{ data: InviteDetails }>(`/api/invites/${encodeURIComponent(token)}`)).data;

export const acceptInvite = (token: string, password: string, passwordConfirmation: string) =>
  publicCall<{ message: string; token: string; user: UserAccount }>(`/api/invites/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
    body: JSON.stringify({ password, passwordConfirmation }),
  });

export { AdmissionsApiError };
