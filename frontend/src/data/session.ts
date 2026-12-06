/**
 * Keeps everyone (students, instructors, admins) signed in until they log out themselves.
 *
 * The server's sign-in token lasts 7 days. Here we swap it for a fresh one (POST /api/auth/refresh)
 * before it runs out: when the app opens (an expired one is renewed before the app is shown), when
 * it comes back to the foreground or online, and every hour. The server renews any genuine token,
 * however old. A refresh that fails because of the network changes nothing: the person stays
 * signed in and we try again later. Only when the server says the account is gone is the saved
 * session cleared.
 */
import type { UserAccount } from '../types';

export const TOKEN_KEY = 'dare_auth_token';
export const USER_KEY = 'dare_user_account';
/** Fired with the new UserAccount when a refresh updates the saved account (same name as AccountSettingsCard's). */
const USER_UPDATED_EVENT = 'dare-user-updated';
/** Fired when the server ended the session (the app sends the person to sign in). */
export const SESSION_ENDED_EVENT = 'dare-session-ended';

/** Refresh when the token has less than this left. */
const REFRESH_BEFORE_S = 3 * 24 * 60 * 60;
const CHECK_EVERY_MS = 60 * 60 * 1000;
/** At start-up, wait at most this long for an expired sign-in to be renewed (a weak connection must not block the app). */
const STARTUP_WAIT_MS = 4000;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

export const getToken = () => read(TOKEN_KEY);

/** Seconds until the token expires (negative once expired); null if it cannot be read. */
function secondsLeft(token: string): number | null {
  try {
    const part = token.split('.')[1];
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    const exp = Number(JSON.parse(json).exp);
    return Number.isFinite(exp) ? exp - Date.now() / 1000 : null;
  } catch {
    return null;
  }
}

let inflight: Promise<string | null> | null = null;

/** Swap the saved token for a fresh one. Resolves to the new token, or null if that was not possible. */
export function refreshSession(): Promise<string | null> {
  const token = getToken();
  if (!token) return Promise.resolve(null);
  inflight ??= (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const body: { token: string; user: UserAccount } = await res.json();
        // Signed out in another tab meanwhile? Then do not bring the session back.
        if (getToken() !== token) return getToken();
        try {
          localStorage.setItem(TOKEN_KEY, body.token);
          if (body.user) {
            const saved = read(USER_KEY);
            const merged = { ...(saved ? JSON.parse(saved) : {}), ...body.user };
            localStorage.setItem(USER_KEY, JSON.stringify(merged));
            window.dispatchEvent(new CustomEvent(USER_UPDATED_EVENT, { detail: merged }));
          }
        } catch { /* storage full or blocked: keep using the old token */ }
        return body.token;
      }
      if (res.status === 401 && getToken() === token) {
        // The server says this account is gone: clear it so the app asks to sign in.
        try {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        } catch { /* ignore */ }
        window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
      }
      return null;
    } catch {
      return null; // offline / weak connection: keep the session, try again later
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Refresh if the token is close to expiring (or already expired, within the server's window). */
export function refreshIfDue(): void {
  const token = getToken();
  if (!token || !navigator.onLine) return;
  const left = secondsLeft(token);
  if (left !== null && left < REFRESH_BEFORE_S) void refreshSession();
}

let installed = false;

/**
 * Start keeping the session alive. Call once when the app starts, and wait for it before showing
 * the app: if the saved sign-in has already expired (the app was not opened for over a week), it
 * is renewed first, so the dashboard never loads with an expired one. Never waits longer than
 * STARTUP_WAIT_MS, and not at all when offline.
 */
export async function startSessionKeeper(): Promise<void> {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const token = getToken();
  const left = token ? secondsLeft(token) : null;
  if (token && navigator.onLine && left !== null && left < 60) {
    await Promise.race([refreshSession(), new Promise(r => window.setTimeout(r, STARTUP_WAIT_MS))]);
  } else {
    refreshIfDue();
  }
  window.addEventListener('online', refreshIfDue);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshIfDue(); });
  window.setInterval(refreshIfDue, CHECK_EVERY_MS);
}

/** The saved account, if this browser has a real (server) session. */
export function savedSession(): UserAccount | null {
  if (!getToken()) return null;
  try {
    const saved = read(USER_KEY);
    return saved ? (JSON.parse(saved) as UserAccount) : null;
  } catch {
    return null;
  }
}

export const dashboardPathFor = (role: UserAccount['role'] | undefined) =>
  role === 'Admin' ? '/dashboard/admin'
  : role === 'Instructor' ? '/dashboard/instructor'
  : role === 'Student' ? '/dashboard/student'
  : null;
