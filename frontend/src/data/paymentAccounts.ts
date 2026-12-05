import { useEffect, useState } from 'react';

/**
 * Where applicants pay the registration fee (bank accounts and mobile money).
 *
 * The admin manages these in Finance → Payment Accounts; they live in the backend
 * (`/api/payment-accounts`). The application form reads through here, so an account the
 * admin adds, edits or hides changes on the form straight away. If the API can't be reached
 * the form falls back to the bundled list below.
 */

export type PaymentAccountType = 'bank' | 'mobile';
export type PaymentAccountStatus = 'Active' | 'Hidden';

export interface PaymentAccount {
  id: string;
  /** Full name shown in the details card. */
  name: string;
  /** Short label for the tab button. */
  shortName: string;
  type: PaymentAccountType;
  /** Brand colour, used for the fallback badge. */
  color: string;
  /** A /images/... path, an https URL or an uploaded data URL. Empty = coloured badge. */
  logo: string | null;
  accountName: string;
  /** Shown as typed; the copy button copies the digits only. */
  accountNumber: string;
  status: PaymentAccountStatus;
  sortOrder: number;
}

/** Fields the admin form sends; the server makes the id. */
export type PaymentAccountInput = Omit<PaymentAccount, 'id' | 'sortOrder'> & { sortOrder?: number };

/** Logos that ship with the app, offered in the admin form. */
export const BUILT_IN_LOGOS: { label: string; src: string }[] = [
  { label: 'CBE', src: '/images/banks/cbe.png' },
  { label: 'telebirr', src: '/images/banks/telebirr.png' },
  { label: 'Awash', src: '/images/banks/awash.png' },
  { label: 'Abyssinia', src: '/images/banks/abyssinia.png' },
  { label: 'Dashen', src: '/images/banks/dashen.png' },
];

/** Up to three letters for the badge shown when there is no logo. */
export function initialsOf(account: Pick<PaymentAccount, 'shortName' | 'name'>): string {
  const text = (account.shortName || account.name).trim();
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.slice(0, 3).map(w => w[0]).join('').toUpperCase();
  return text.length <= 3 ? text : text.slice(0, 2);
}

const ACCOUNT_NAME = 'Dare Beauty Training Institute';

/** Used only when the server can't be reached. The real list is edited by the admin. */
export const DEFAULT_PAYMENT_ACCOUNTS: PaymentAccount[] = [
  { id: 'cbe', name: 'Commercial Bank of Ethiopia', shortName: 'CBE', type: 'bank', color: '#7B2C8F', logo: '/images/banks/cbe.png', accountName: ACCOUNT_NAME, accountNumber: '1000 0000 0000 0', status: 'Active', sortOrder: 10 },
  { id: 'telebirr', name: 'telebirr', shortName: 'telebirr', type: 'mobile', color: '#0B7BC1', logo: '/images/banks/telebirr.png', accountName: ACCOUNT_NAME, accountNumber: '0900 000 000', status: 'Active', sortOrder: 20 },
  { id: 'awash', name: 'Awash Bank', shortName: 'Awash', type: 'bank', color: '#F18A1F', logo: '/images/banks/awash.png', accountName: ACCOUNT_NAME, accountNumber: '0130 0000 0000 00', status: 'Active', sortOrder: 30 },
  { id: 'abyssinia', name: 'Bank of Abyssinia', shortName: 'Abyssinia', type: 'bank', color: '#C9A227', logo: '/images/banks/abyssinia.png', accountName: ACCOUNT_NAME, accountNumber: '0000 0000 0', status: 'Active', sortOrder: 40 },
  { id: 'dashen', name: 'Dashen Bank', shortName: 'Dashen', type: 'bank', color: '#1B3F8B', logo: '/images/banks/dashen.png', accountName: ACCOUNT_NAME, accountNumber: '0000 0000 0000 00', status: 'Active', sortOrder: 50 },
];

export class PaymentAccountApiError extends Error {
  constructor(message: string, public fieldErrors: Record<string, string[]> = {}) {
    super(message);
  }
}

// ── Public list (application form) ────────────────────────────────────────────

let publicCache: PaymentAccount[] | null = null;
let inflight: Promise<PaymentAccount[]> | null = null;
const listeners = new Set<(accounts: PaymentAccount[]) => void>();

async function fetchPublicAccounts(): Promise<PaymentAccount[]> {
  try {
    const res = await fetch('/api/payment-accounts', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body: { data: PaymentAccount[] } = await res.json();
    return Array.isArray(body.data) ? body.data : DEFAULT_PAYMENT_ACCOUNTS;
  } catch {
    return publicCache ?? DEFAULT_PAYMENT_ACCOUNTS;
  }
}

/** Re-read the public list and push it to every mounted form (call after an admin change). */
export function refreshPaymentAccounts(): Promise<PaymentAccount[]> {
  inflight ??= fetchPublicAccounts().then(list => {
    publicCache = list;
    inflight = null;
    listeners.forEach(fn => fn(list));
    return list;
  });
  return inflight;
}

/** Accounts applicants can pay into. Re-reads each time a form opens, so admin edits show up. */
export function usePaymentAccounts(): PaymentAccount[] {
  const [accounts, setAccounts] = useState<PaymentAccount[]>(publicCache ?? DEFAULT_PAYMENT_ACCOUNTS);

  useEffect(() => {
    listeners.add(setAccounts);
    if (publicCache) setAccounts(publicCache);
    void refreshPaymentAccounts();
    return () => { listeners.delete(setAccounts); };
  }, []);

  return accounts;
}

export const findPaymentAccount = (accounts: PaymentAccount[], id: string | undefined) =>
  accounts.find(a => a.id === id) ?? accounts[0];

// ── Admin management ──────────────────────────────────────────────────────────

function readToken(): string | null {
  try { return localStorage.getItem('dare_auth_token'); } catch { return null; }
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  if (!token) {
    throw new PaymentAccountApiError(
      "You're using an offline demo sign-in, which can't save to the server. Sign out and sign in with an admin account (for example admin@darebeauty.edu.et).",
    );
  }
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new PaymentAccountApiError('Cannot reach the server. Check that the backend is running.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new PaymentAccountApiError('Your session has expired. Please sign out and sign in again.');
    if (res.status === 403) throw new PaymentAccountApiError('Only admins can manage payment accounts.');
    if (res.status === 404) throw new PaymentAccountApiError('This payment option no longer exists. Refresh the list.');
    if (res.status >= 500) throw new PaymentAccountApiError('The server had a problem. Its database may need `php artisan migrate`; check the backend logs.');
    throw new PaymentAccountApiError(body.error || body.message || `Request failed (${res.status}).`, body.errors || {});
  }
  return body as T;
}

export async function listAdminPaymentAccounts(): Promise<PaymentAccount[]> {
  return (await adminRequest<{ data: PaymentAccount[] }>('/api/dashboard/payment-accounts')).data;
}

export async function createPaymentAccount(input: PaymentAccountInput): Promise<PaymentAccount> {
  const body = await adminRequest<{ data: PaymentAccount }>('/api/dashboard/payment-accounts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  void refreshPaymentAccounts();
  return body.data;
}

export async function updatePaymentAccount(id: string, input: Partial<PaymentAccountInput>): Promise<PaymentAccount> {
  const body = await adminRequest<{ data: PaymentAccount }>(`/api/dashboard/payment-accounts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  void refreshPaymentAccounts();
  return body.data;
}

export async function deletePaymentAccount(id: string): Promise<void> {
  await adminRequest(`/api/dashboard/payment-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  void refreshPaymentAccounts();
}

/** Shrinks an uploaded logo to a 128px square PNG data URL (keeps the database small). */
export function logoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      reject(new Error('Please choose a PNG, JPEG or WebP image.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error('Could not read the image.')); return; }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      const scale = Math.min(size / img.width, size / img.height) * 0.9;
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the image.')); };
    img.src = url;
  });
}
