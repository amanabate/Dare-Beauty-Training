import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, MapPin, QrCode, RefreshCw, WifiOff } from 'lucide-react';
import { QrScanner } from './QrScanner';
import { CheckInStep, useQrCheckIn } from './useQrCheckIn';
import { QrApiError, TodayStatus, getTodayStatus, looksLikeAttendanceQr } from '../../data/qrAttendanceApi';

const CARD = 'bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)]';

const timeText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';

/** What is happening right now in a check-in, in words. */
export function CheckInProgress({ step }: { step: CheckInStep }) {
  if (step.kind === 'locating') {
    return (
      <div role="status" className="p-3 rounded-md bg-inset text-xs flex items-center gap-2 text-[var(--text-secondary)]">
        <Loader2 className="w-4 h-4 animate-spin text-gold-ink" /> Getting your GPS location… keep the page open.
      </div>
    );
  }
  if (step.kind === 'sending') {
    return (
      <div role="status" className="p-3 rounded-md bg-inset text-xs flex items-center gap-2 text-[var(--text-secondary)]">
        {step.waitingForNetwork ? <WifiOff className="w-4 h-4 text-warning shrink-0" /> : <Loader2 className="w-4 h-4 animate-spin text-gold-ink shrink-0" />}
        {step.waitingForNetwork
          ? `Weak or no connection — trying again automatically${step.attempt > 1 ? ` (try ${step.attempt})` : ''}. Keep this page open.`
          : `Verifying your check-in (location ±${Math.round(step.accuracy)} m)${step.attempt > 1 ? `, try ${step.attempt}` : ''}…`}
      </div>
    );
  }
  if (step.kind === 'done') {
    const d = step.result.data;
    return (
      <div role="status" className="p-3 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-xs text-success flex items-start gap-2">
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-px" />
        <span>
          <strong>{step.already ? "You're checked in for today." : step.result.message}</strong>
          {!step.already && Number.isFinite(d.distanceM) && <><br />{Math.round(d.distanceM)} m from the institute · {timeText(d.checkedInAt)}</>}
        </span>
      </div>
    );
  }
  if (step.kind === 'failed') {
    return (
      <div role="alert" className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-danger flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />{step.message}
      </div>
    );
  }
  return null;
}

/** Student → Attendance: check in by scanning the institute's QR code; their phone's GPS is verified. */
export function StudentQrCheckIn() {
  const [today, setToday] = useState<TodayStatus | null>(null);
  const [loadError, setLoadError] = useState('');
  const [scanning, setScanning] = useState(false);
  const { step, run, prepare, reset } = useQrCheckIn(today?.maxAccuracyM ?? 50, today?.maxLocationAgeS ?? 60);

  const load = useCallback(async () => {
    try {
      setToday(await getTodayStatus());
      setLoadError('');
    } catch (e) {
      setLoadError(e instanceof QrApiError ? e.message : 'Could not load today\'s attendance.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (step.kind === 'done') void load(); }, [step.kind, load]);

  const onScanned = useCallback((text: string) => {
    setScanning(false);
    if (!looksLikeAttendanceQr(text)) {
      reset();
      setLoadError('That is not the Dare Beauty Institute attendance QR code. Scan the code displayed at the institute.');
      return;
    }
    setLoadError('');
    void run(text);
  }, [run, reset]);

  const busy = step.kind === 'locating' || step.kind === 'sending';
  const record = today?.record;

  return (
    <div className={`${CARD} p-5 space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold font-serif text-[var(--text-primary)] flex items-center gap-2"><QrCode className="w-4 h-4 text-gold-ink" /> Today's check-in</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Scan the institute's QR code with this phone while you are at Dare Beauty Institute. Your location is checked automatically.
          </p>
        </div>
        <button onClick={() => void load()} aria-label="Refresh" className="p-2 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-secondary)]"><RefreshCw className="w-4 h-4" /></button>
      </div>

      {record ? (
        <div className="p-4 rounded-md bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-success shrink-0" />
          <div className="text-xs">
            <div className="font-bold text-[var(--text-primary)] text-sm">{record.status} today</div>
            <div className="text-[var(--text-secondary)]">
              {record.method === 'qr' ? `Checked in with QR at ${timeText(record.checkedInAt)}` : 'Recorded by the institute'}
            </div>
          </div>
        </div>
      ) : (
        <>
          <button
            onClick={() => { reset(); setLoadError(''); prepare(); setScanning(true); }}
            disabled={busy || (today ? !today.open || !today.linked : false)}
            className="w-full py-3 rounded-md bg-gold text-black font-bold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
            {busy ? 'Checking in…' : 'Scan QR code to check in'}
          </button>
          {today && !today.linked && <p className="text-xs text-warning">Your account is not linked to a student record yet. Please contact the office.</p>}
          {today && today.linked && !today.open && (
            <p className="text-xs text-warning flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 shrink-0" />
              {today.closedReason === 'not_configured'
                ? "Check-in isn't set up yet: the institute's location has not been saved. Please ask the office."
                : today.closedReason === 'no_qr'
                ? 'QR check-in is switched off right now. Please ask the office.'
                : `Check-in is closed now. Open ${today.hours}.`}
            </p>
          )}
          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0" /> Allow location and turn on GPS / precise location. You can also scan the code with your phone's camera app.
          </p>
        </>
      )}

      <CheckInProgress step={step} />
      {loadError && <p role="alert" className="text-xs text-danger">{loadError}</p>}

      {scanning && <QrScanner onResult={onScanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
