import { useEffect, useState } from 'react';
import { TrainingProgram } from '../types';
import { programsData } from './programsData';

/**
 * Single source of truth for training programs.
 *
 * Programs live in the backend (`/api/programs`). The landing page, the application form
 * and the admin dashboard all read through here, so a program the admin adds, edits or
 * hides shows up everywhere. If the API can't be reached the public pages fall back to
 * the bundled list in programsData.ts, so the site never renders without programs.
 */

export type ProgramStatus = 'Active' | 'Hidden';
export type ProgramCategory = TrainingProgram['category'];

/** A program as the admin manages it: the public fields plus fee, instructor and visibility. */
export interface ManagedProgram extends TrainingProgram {
  fee: number | null;
  instructor: string | null;
  status: ProgramStatus;
  sortOrder: number;
}

/** Fields the admin form sends; the server makes the id. */
export type ProgramInput = Omit<ManagedProgram, 'id' | 'sortOrder'> & { sortOrder?: number };

export const PROGRAM_CATEGORIES: { id: ProgramCategory; label: string }[] = [
  { id: 'hair', label: 'Hair Dressing' },
  { id: 'barber', label: 'Barbering' },
  { id: 'makeup', label: 'Makeup' },
  { id: 'nails', label: 'Nail Technology' },
  { id: 'therapy', label: 'Beauty Therapy' },
  { id: 'lashes', label: 'Eyelashes' },
  { id: 'waxing', label: 'Waxing' },
];

export class ProgramApiError extends Error {
  constructor(message: string, public fieldErrors: Record<string, string[]> = {}) {
    super(message);
  }
}

// ── Public list (landing page, application form) ────────────────────────────────

let publicCache: TrainingProgram[] | null = null;
let inflight: Promise<TrainingProgram[]> | null = null;
const listeners = new Set<(programs: TrainingProgram[]) => void>();

async function fetchPublicPrograms(): Promise<TrainingProgram[]> {
  try {
    const res = await fetch('/api/programs', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body: { data: TrainingProgram[] } = await res.json();
    return Array.isArray(body.data) ? body.data : programsData;
  } catch {
    return publicCache ?? programsData;
  }
}

// Other open tabs (the website in one tab, the dashboard in another) hear about admin changes
// here, so a new or renamed program shows up there without reloading the page.
const channel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dare-programs') : null;
channel?.addEventListener('message', () => { void refreshPublicPrograms(); notifyAdmin(); });

/** Tell this tab and every other open tab that the programs changed. */
function programsChanged(): void {
  void refreshPublicPrograms();
  notifyAdmin();
  channel?.postMessage('changed');
}

// Admin lists (hidden programs included) re-read themselves when told.
const adminListeners = new Set<() => void>();
function notifyAdmin(): void {
  adminListeners.forEach(fn => fn());
}

// Coming back to a tab re-reads the list (at most every 30 s), for changes made elsewhere.
let lastFetch = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && listeners.size && Date.now() - lastFetch > 30_000) {
      void refreshPublicPrograms();
      notifyAdmin();
    }
  });
}

/** Re-read the public list and push it to every mounted page (call after an admin change). */
export function refreshPublicPrograms(): Promise<TrainingProgram[]> {
  lastFetch = Date.now();
  inflight ??= fetchPublicPrograms().then(list => {
    publicCache = list;
    inflight = null;
    listeners.forEach(fn => fn(list));
    return list;
  });
  return inflight;
}

/** Programs visitors can see and apply for. Starts from the bundled list, then the live one. */
export function usePublicPrograms(): TrainingProgram[] {
  const [programs, setPrograms] = useState<TrainingProgram[]>(publicCache ?? programsData);

  useEffect(() => {
    listeners.add(setPrograms);
    if (publicCache) setPrograms(publicCache);
    else void refreshPublicPrograms();
    return () => { listeners.delete(setPrograms); };
  }, []);

  return programs;
}

// ── Admin management ───────────────────────────────────────────────────────────

/**
 * Every program for the admin's own forms (add student, instructor subjects, fees…), hidden
 * ones included, so a student can be registered in a program before it is on the website.
 * Kept live like the public list. Falls back to the public list on an offline demo sign-in.
 */
export function useAdminPrograms(): TrainingProgram[] {
  const publicList = usePublicPrograms();
  const [all, setAll] = useState<ManagedProgram[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (!hasToken()) return;
      listAdminPrograms().then(list => { if (!cancelled) setAll(list); }).catch(() => { /* keep the last list */ });
    };
    load();
    adminListeners.add(load);
    return () => { cancelled = true; adminListeners.delete(load); };
  }, []);

  return all ?? publicList;
}

function authHeaders(): HeadersInit {
  let token: string | null = null;
  try { token = localStorage.getItem('dare_auth_token'); } catch { /* ignore */ }
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function hasToken(): boolean {
  try { return !!localStorage.getItem('dare_auth_token'); } catch { return false; }
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!hasToken()) {
    throw new ProgramApiError(
      "You're using an offline demo sign-in, which can't save to the server. Sign out and sign in with an admin account (for example admin@darebeauty.edu.et).",
    );
  }
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: authHeaders() });
  } catch {
    throw new ProgramApiError('Cannot reach the server. Check that the backend is running.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new ProgramApiError('Your session has expired. Please sign out and sign in again.');
    if (res.status === 403) throw new ProgramApiError('Only admins can manage programs.');
    if (res.status >= 500) {
      throw new ProgramApiError('The server had a problem loading programs. Its database may be unavailable; check the backend logs.');
    }
    throw new ProgramApiError(body.error || body.message || `Request failed (${res.status}).`, body.errors || {});
  }
  return body as T;
}

export async function listAdminPrograms(): Promise<ManagedProgram[]> {
  const body = await adminRequest<{ data: ManagedProgram[] }>('/api/dashboard/programs');
  return body.data;
}

export async function createProgram(input: ProgramInput): Promise<ManagedProgram> {
  const body = await adminRequest<{ data: ManagedProgram }>('/api/dashboard/programs', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  programsChanged();
  return body.data;
}

export async function updateProgram(id: string, input: Partial<ProgramInput>): Promise<ManagedProgram> {
  const body = await adminRequest<{ data: ManagedProgram }>(`/api/dashboard/programs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  programsChanged();
  return body.data;
}

export async function deleteProgram(id: string): Promise<void> {
  await adminRequest(`/api/dashboard/programs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  programsChanged();
}

/** Uploads a program photo (JPG, PNG or WebP, ≤ 5 MB) and returns the URL to save as `image`. */
export async function uploadProgramImage(file: File): Promise<string> {
  if (!hasToken()) {
    throw new ProgramApiError("You're using an offline demo sign-in, which can't upload photos. Sign in with an admin account.");
  }
  const form = new FormData();
  form.append('image', file);
  const headers = authHeaders() as Record<string, string>;
  delete headers['Content-Type']; // the browser sets the multipart boundary
  let res: Response;
  try {
    res = await fetch('/api/dashboard/program-images', { method: 'POST', headers, body: form });
  } catch {
    throw new ProgramApiError('Cannot reach the server. Check your connection and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new ProgramApiError('Your session has expired. Please sign out and sign in again.');
    if (res.status === 403) throw new ProgramApiError('Only admins can upload program photos.');
    if (res.status === 413) throw new ProgramApiError('The photo is too large. Choose one under 5 MB.');
    throw new ProgramApiError(body.errors?.image?.[0] || body.error || body.message || `Upload failed (${res.status}).`);
  }
  return body.url as string;
}

export const formatFee = (fee: number | null | undefined) =>
  fee == null ? 'Not set' : `${fee.toLocaleString('en-US')} ETB`;
