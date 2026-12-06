/**
 * Institute-wide QR attendance (QrAttendanceController). There is ONE QR code for the whole
 * institute; students scan it with their own phone and the server checks their GPS location.
 */

const TOKEN_KEY = 'dare_auth_token';

export class QrApiError extends Error {
  constructor(message: string, public status = 0, public reason: string | null = null, public fieldErrors: Record<string, string[]> = {}) {
    super(message);
  }
}

/** Requests give up after this long, so a weak connection is retried instead of hanging. */
const DEFAULT_TIMEOUT_MS = 15000;

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  let token: string | null = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch { /* ignore */ }
  if (!token) throw new QrApiError('Sign in with your own account to use QR attendance.', 401, 'signed_out');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    // No connection, or it was too slow: the caller may retry.
    throw new QrApiError('Cannot reach the server. Check your internet connection and try again.', 0, 'network');
  } finally {
    window.clearTimeout(timer);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      res.status === 401 ? 'Your session has expired. Please sign in again.'
      : res.status === 429 ? 'Too many attempts. Wait a minute and try again.'
      : res.status >= 500 ? 'The server had a problem. Please try again in a moment.'
      : body.error || body.message || `Request failed (${res.status}).`;
    throw new QrApiError(message, res.status, body.reason ?? null, body.errors ?? {});
  }
  return body as T;
}

// ── Types ──────────────────────────────────────────────────────────────────────

export interface AttendanceSettings {
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  maxAccuracyM: number;
  maxLocationAgeS: number;
  timezone: string;
  checkInOpens: string;
  checkInCloses: string;
  lateAfter: string | null;
  checkInDays: number[];
  configured: boolean;
  updatedAt: string | null;
}

export interface QrState {
  settings: AttendanceSettings;
  active: { id: number; token: string; createdAt: string; createdBy: string | null } | null;
  history: { id: number; status: 'active' | 'deactivated' | 'replaced'; createdAt: string; createdBy: string | null; deactivatedAt: string | null; acceptedCount: number }[];
  today: { accepted: number; rejected: number };
}

export interface CheckInLogEntry {
  id: number;
  studentId: string | null;
  studentName: string | null;
  qrCodeId: number | null;
  attendanceRecordId: number | null;
  result: 'accepted' | 'rejected';
  reason: string;
  message: string;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  distanceM: number | null;
  locationAt: string | null;
  ip: string | null;
  at: string;
}

export interface TodayStatus {
  date: string;
  linked: boolean;
  record: { status: 'Present' | 'Late' | 'Absent'; method: 'qr' | 'manual'; checkedInAt: string | null } | null;
  open: boolean;
  /** Why check-in is closed (null when open). */
  closedReason: 'not_configured' | 'no_qr' | 'outside_hours' | null;
  hours: string;
  maxAccuracyM: number;
  maxLocationAgeS: number;
}

export interface CheckInResult {
  message: string;
  data: { status: 'Present' | 'Late'; date: string; checkedInAt: string | null; distanceM: number };
}

export type SettingsInput = Omit<AttendanceSettings, 'configured' | 'updatedAt' | 'latitude' | 'longitude'> & { latitude: number; longitude: number };

// ── Admin ──────────────────────────────────────────────────────────────────────

export const getQrState = async () => (await call<{ data: QrState }>('/api/dashboard/attendance-qr')).data;

export const generateQr = async () => call<{ message: string; data: QrState }>('/api/dashboard/attendance-qr', { method: 'POST', body: '{}' });

export const deactivateQr = async () => call<{ message: string; data: QrState }>('/api/dashboard/attendance-qr/deactivate', { method: 'POST', body: '{}' });

export const saveAttendanceSettings = async (input: SettingsInput) =>
  call<{ message: string; data: QrState }>('/api/dashboard/attendance-settings', { method: 'PUT', body: JSON.stringify(input) });

export async function listCheckIns(filters: { date?: string; result?: 'accepted' | 'rejected' } = {}): Promise<CheckInLogEntry[]> {
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  return (await call<{ data: CheckInLogEntry[] }>(`/api/dashboard/attendance-check-ins${q ? `?${q}` : ''}`)).data;
}

// ── Student ────────────────────────────────────────────────────────────────────

export const getTodayStatus = async () => (await call<{ data: TodayStatus }>('/api/student/attendance/today')).data;

export const submitCheckIn = (input: { qr: string; latitude: number; longitude: number; accuracy: number; locationTimestamp: number }, timeoutMs?: number) =>
  call<CheckInResult>('/api/student/attendance/check-in', { method: 'POST', body: JSON.stringify(input) }, timeoutMs);

// ── Helpers ────────────────────────────────────────────────────────────────────

/** What the printed QR code contains: a link, so a phone's own camera app also opens the check-in page. */
export const checkInUrl = (token: string) => `${window.location.origin}/attend?code=${encodeURIComponent(token)}`;

/** Our codes start with this; anything else scanned is not the institute's attendance code. */
export const looksLikeAttendanceQr = (text: string) => text.includes('DBI-ATT1.');

export const REASON_LABEL: Record<string, string> = {
  accepted: 'Checked in',
  already_checked_in: 'Already checked in',
  qr_invalid: 'Not our QR code',
  qr_replaced: 'Old QR code',
  qr_inactive: 'QR switched off',
  not_configured: 'Location not set up',
  outside_hours: 'Outside check-in hours',
  location_missing: 'No location',
  location_suspicious: 'Suspicious location',
  location_inaccurate: 'Location not accurate',
  location_stale: 'Old location reading',
  out_of_range: 'Not at the institute',
  not_linked: 'No student record',
  not_eligible: 'Not enrolled',
};

/**
 * A fresh, high-accuracy GPS reading from this device. Keeps listening (up to `waitMs`) until the
 * reading is at least as accurate as `wantAccuracyM`, then returns the best one it got.
 */
export function getPreciseLocation(wantAccuracyM: number, waitMs = 20000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser cannot read your location. Use Chrome or Safari on your phone.'));
      return;
    }
    if (!window.isSecureContext) {
      reject(new Error('Location only works on a secure (https) page. Open the institute site with https://.'));
      return;
    }
    let best: GeolocationPosition | null = null;
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      navigator.geolocation.clearWatch(watchId);
      window.clearTimeout(timer);
      fn();
    };
    const watchId = navigator.geolocation.watchPosition(
      pos => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
        if (pos.coords.accuracy <= wantAccuracyM) finish(() => resolve(pos));
      },
      err => finish(() => reject(new Error(
        err.code === err.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location for this site in your browser settings, then try again.'
          : err.code === err.TIMEOUT
          ? 'Getting your location took too long. Turn on GPS / precise location and try again.'
          : 'Your location is not available. Turn on GPS / precise location and try again.',
      ))),
      { enableHighAccuracy: true, maximumAge: 0, timeout: waitMs },
    );
    const timer = window.setTimeout(() => finish(() => (best ? resolve(best) : reject(new Error('Getting your location took too long. Turn on GPS and try again.')))), waitMs);
  });
}
