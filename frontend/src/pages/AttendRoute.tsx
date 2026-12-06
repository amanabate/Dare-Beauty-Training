import { useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { MapPin, QrCode, RefreshCw } from 'lucide-react';
import { UserAccount } from '@/types';
import { usePageTitle } from '@/utils/usePageTitle';
import { CheckInProgress } from '@/components/attendance/StudentQrCheckIn';
import { useQrCheckIn } from '@/components/attendance/useQrCheckIn';
import { looksLikeAttendanceQr } from '@/data/qrAttendanceApi';

/**
 * /attend?code=… — where the institute QR code leads when a phone's own camera app scans it.
 * Signed-in students are checked in right away (with their phone's GPS); others sign in first
 * and come back here.
 */
export function AttendRoute() {
  usePageTitle('Check in | Dare Beauty Institute');
  const [params] = useSearchParams();
  const code = params.get('code') ?? '';
  const { step, run } = useQrCheckIn();
  const started = useRef(false);

  const { user, hasToken } = useMemo(() => {
    try {
      const saved = localStorage.getItem('dare_user_account');
      return { user: saved ? (JSON.parse(saved) as UserAccount) : null, hasToken: !!localStorage.getItem('dare_auth_token') };
    } catch {
      return { user: null, hasToken: false };
    }
  }, []);

  const validCode = looksLikeAttendanceQr(code);
  const isStudent = !!user && user.role === 'Student' && hasToken;
  const here = `/attend?code=${encodeURIComponent(code)}`;

  useEffect(() => {
    if (validCode && isStudent && !started.current) {
      started.current = true;
      void run(code);
    }
  }, [validCode, isStudent, code, run]);

  return (
    <main className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--bg-panel)] border border-[var(--border-default)] rounded-lg shadow-[var(--shadow-card)] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-md bg-gold/15 text-gold-ink flex items-center justify-center"><QrCode className="w-5 h-5" /></span>
          <div>
            <h1 className="text-lg font-bold font-serif">Attendance check-in</h1>
            <p className="text-xs text-[var(--text-secondary)]">Dare Beauty Institute</p>
          </div>
        </div>

        {!validCode ? (
          <p className="text-sm text-danger">This link is not a valid attendance QR code. Scan the code displayed at the institute.</p>
        ) : !isStudent ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {user && hasToken ? `You are signed in as ${user.fullName} (${user.role}). Check-in is for students: sign in with your student account.` : 'Sign in with your student account to check in.'}
            </p>
            <Link to={`/auth/signin?redirect=${encodeURIComponent(here)}`} className="block w-full py-2.5 rounded-md bg-gold text-black font-bold text-sm text-center hover:brightness-110">
              Sign in to check in
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-px" /> Signed in as {user!.fullName}. Allow location when your browser asks; you must be at the institute.
            </p>
            <CheckInProgress step={step} />
            {step.kind === 'failed' && (
              <button onClick={() => void run(code)} className="w-full py-2.5 rounded-md bg-gold text-black font-bold text-sm flex items-center justify-center gap-2 hover:brightness-110">
                <RefreshCw className="w-4 h-4" /> Try again
              </button>
            )}
            <Link to="/dashboard/student" className="block text-center text-xs font-semibold text-gold-ink underline">Go to my dashboard</Link>
          </div>
        )}
      </div>
    </main>
  );
}
