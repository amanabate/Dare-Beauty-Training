import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle, Crosshair, Download, Loader2, MapPin, Maximize2, Power, Printer, QrCode, RefreshCw, ShieldCheck, X, XCircle,
} from 'lucide-react';
import {
  CheckInLogEntry, QrApiError, QrState, REASON_LABEL, SettingsInput, checkInUrl, deactivateQr, generateQr, getPreciseLocation,
  getQrState, listCheckIns, saveAttendanceSettings,
} from '../../data/qrAttendanceApi';

const CARD = 'bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)]';
const INPUT =
  'w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all';
const LABEL = 'block text-[10px] font-bold font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1';
const DAYS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];

const errorText = (e: unknown, fallback: string) => (e instanceof QrApiError ? e.message : fallback);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Admin → Attendance → QR check-in. ONE QR code for the whole institute: generate, display,
 * download/print, deactivate or regenerate it; set the institute's GPS point and rules; and see
 * every check-in attempt (the audit log).
 */
export function AdminQrAttendancePanel() {
  const [state, setState] = useState<QrState | null>(null);
  const [qrImage, setQrImage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const flash = (tone: 'ok' | 'error', text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(n => (n?.text === text ? null : n)), 7000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setState(await getQrState());
    } catch (e) {
      flash('error', errorText(e, 'Could not load QR attendance.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Draw the active code (it holds a link, so a phone's own camera app opens the check-in page).
  const token = state?.active?.token;
  useEffect(() => {
    if (!token) { setQrImage(''); return; }
    // The QR library is loaded only here, not with the rest of the dashboard.
    let cancelled = false;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(checkInUrl(token), { width: 640, margin: 2, errorCorrectionLevel: 'M' }))
      .then(url => { if (!cancelled) setQrImage(url); })
      .catch(() => { if (!cancelled) setQrImage(''); });
    return () => { cancelled = true; };
  }, [token]);

  const act = async (fn: () => Promise<{ message: string; data: QrState }>) => {
    setBusy(true);
    try {
      const res = await fn();
      setState(res.data);
      flash('ok', res.message);
    } catch (e) {
      flash('error', errorText(e, 'That did not work. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const regenerate = () => {
    if (state?.active && !window.confirm('Generate a new QR code? The current code stops working immediately: replace every printed or displayed copy.')) return;
    void act(generateQr);
  };
  const deactivate = () => {
    if (!window.confirm('Deactivate the QR code? No student can check in until you generate a new one.')) return;
    void act(deactivateQr);
  };

  const download = () => {
    if (!qrImage) return;
    const a = document.createElement('a');
    a.href = qrImage;
    a.download = 'Dare_Beauty_Attendance_QR.png';
    a.click();
  };

  const print = () => {
    if (!qrImage) return;
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) { flash('error', 'Allow pop-ups to print the QR code.'); return; }
    w.document.write(`<!DOCTYPE html><html><head><title>Attendance QR - Dare Beauty Institute</title>
      <style>body{font-family:Georgia,serif;text-align:center;padding:40px;color:#111}h1{margin:0 0 6px}p{font-family:Arial,sans-serif;color:#444}img{width:480px;max-width:90vw;margin:24px auto;display:block}</style>
      </head><body><h1>Dare Beauty Institute</h1><p>Student attendance — scan with your phone while at the institute</p>
      <img src="${qrImage}" alt="Attendance QR code" /><p>Sign in with your student account · allow location · one check-in per day</p>
      <script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };

  if (loading && !state) {
    return <div className={`${CARD} p-6 text-xs text-[var(--text-muted)] flex items-center justify-center gap-2`}><Loader2 className="w-4 h-4 animate-spin" /> Loading QR attendance…</div>;
  }
  if (!state) {
    return (
      <div className={`${CARD} p-6 text-xs text-[var(--text-muted)] text-center space-y-2`}>
        <p>{notice?.text ?? 'QR attendance is saved on the server. Sign in with your admin account to manage it.'}</p>
        <button onClick={() => void load()} className="px-3 py-1.5 rounded-md bg-hover text-[var(--text-primary)] font-semibold">Try again</button>
      </div>
    );
  }

  const configured = state.settings.configured;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2"><QrCode className="w-5 h-5 text-gold-ink" /> QR check-in</h2>
          <p className="text-xs text-[var(--text-secondary)]">One QR code for the whole institute. Students scan it with their own phone; the system checks they are at the institute before recording attendance.</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="self-start flex items-center gap-2 px-3.5 py-2 rounded-md bg-hover hover:bg-hover-strong text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div role="status" className={`flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold border ${
          notice.tone === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-success' : 'bg-red-500/10 border-red-500/30 text-danger'
        }`}>
          {notice.tone === 'ok' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}{notice.text}
        </div>
      )}
      {!configured && (
        <div className="p-3 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-warning flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
          Set the institute's location below first. Until then every check-in is refused.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* The QR code */}
        <div className={`${CARD} p-5 lg:col-span-2 flex flex-col gap-4`}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--text-primary)]">Institute QR code</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${state.active ? 'bg-emerald-500/20 text-success' : 'bg-hover text-[var(--text-muted)]'}`}>
              {state.active ? 'Active' : 'Off'}
            </span>
          </div>
          {state.active ? (
            <>
              <div className="mx-auto p-3 rounded-md bg-white border border-[var(--border-default)]">
                {qrImage ? <img src={qrImage} alt="Institute attendance QR code" className="w-56 h-56" /> : <div className="w-56 h-56 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-gray-400" /></div>}
              </div>
              <p className="text-[11px] text-[var(--text-muted)] text-center">Made {when(state.active.createdAt)}{state.active.createdBy ? ` by ${state.active.createdBy}` : ''}</p>
              <div className="grid grid-cols-3 gap-2">
                <button onClick={() => setFullscreen(true)} className="py-2 rounded-md bg-hover hover:bg-hover-strong text-[11px] font-semibold text-[var(--text-primary)] flex flex-col items-center gap-1"><Maximize2 className="w-4 h-4" />Display</button>
                <button onClick={download} className="py-2 rounded-md bg-hover hover:bg-hover-strong text-[11px] font-semibold text-[var(--text-primary)] flex flex-col items-center gap-1"><Download className="w-4 h-4" />Download</button>
                <button onClick={print} className="py-2 rounded-md bg-hover hover:bg-hover-strong text-[11px] font-semibold text-[var(--text-primary)] flex flex-col items-center gap-1"><Printer className="w-4 h-4" />Print</button>
              </div>
              <div className="flex gap-2">
                <button onClick={regenerate} disabled={busy} className="flex-1 py-2.5 rounded-md bg-gold text-black text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-60">
                  <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                </button>
                <button onClick={deactivate} disabled={busy} className="flex-1 py-2.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger text-xs font-bold flex items-center justify-center gap-1.5">
                  <Power className="w-3.5 h-3.5" /> Deactivate
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-6">
              <QrCode className="w-12 h-12 text-[var(--text-muted)]" />
              <p className="text-xs text-[var(--text-muted)]">No active QR code. Students cannot check in.</p>
              <button onClick={regenerate} disabled={busy} className="px-4 py-2.5 rounded-md bg-gold text-black text-xs font-bold flex items-center gap-1.5 hover:brightness-110 disabled:opacity-60">
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />} Generate QR code
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="p-2.5 rounded-md bg-inset"><div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Checked in today</div><div className="text-lg font-mono font-bold text-success">{state.today.accepted}</div></div>
            <div className="p-2.5 rounded-md bg-inset"><div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Refused today</div><div className="text-lg font-mono font-bold text-danger">{state.today.rejected}</div></div>
          </div>
        </div>

        {/* Location and rules */}
        <SettingsForm state={state} onSaved={(s, msg) => { setState(s); flash('ok', msg); }} onError={msg => flash('error', msg)} />
      </div>

      <CheckInLog refreshKey={`${state.today.accepted}-${state.today.rejected}`} />

      {/* Code history */}
      <div className={`${CARD} overflow-x-auto`}>
        <div className="px-4 py-3 text-sm font-semibold text-[var(--text-primary)] border-b border-[var(--border-default)]">QR code history</div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
              <th className="p-3">Code</th><th className="p-3">Status</th><th className="p-3">Made</th><th className="p-3 hidden sm:table-cell">Ended</th><th className="p-3">Check-ins</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {state.history.map(h => (
              <tr key={h.id}>
                <td className="p-3 font-mono text-[var(--text-secondary)]">#{h.id}</td>
                <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${h.status === 'active' ? 'bg-emerald-500/20 text-success' : 'bg-hover text-[var(--text-muted)]'}`}>{h.status === 'active' ? 'Active' : h.status === 'replaced' ? 'Replaced' : 'Deactivated'}</span></td>
                <td className="p-3 text-[var(--text-secondary)] whitespace-nowrap">{when(h.createdAt)}{h.createdBy ? <span className="block text-[11px] text-[var(--text-muted)]">{h.createdBy}</span> : null}</td>
                <td className="p-3 text-[var(--text-secondary)] whitespace-nowrap hidden sm:table-cell">{when(h.deactivatedAt)}</td>
                <td className="p-3 font-mono">{h.acceptedCount}</td>
              </tr>
            ))}
            {!state.history.length && <tr><td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">No QR code generated yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {fullscreen && qrImage && (
        <div className="fixed inset-0 z-[70] bg-white text-black flex flex-col items-center justify-center gap-4 p-6" role="dialog" aria-label="Attendance QR code, full screen">
          <button onClick={() => setFullscreen(false)} aria-label="Close" className="absolute top-4 right-4 p-2 rounded-md hover:bg-black/5"><X className="w-6 h-6" /></button>
          <h2 className="text-2xl sm:text-3xl font-bold font-serif">Dare Beauty Institute</h2>
          <p className="text-sm text-gray-600">Scan with your phone to check in · allow location</p>
          <img src={qrImage} alt="Institute attendance QR code" className="w-[min(80vw,70vh)] h-[min(80vw,70vh)]" />
        </div>
      )}
    </section>
  );
}

function SettingsForm({ state, onSaved, onError }: { state: QrState; onSaved: (s: QrState, message: string) => void; onError: (message: string) => void }) {
  const s = state.settings;
  const [form, setForm] = useState({
    latitude: s.latitude?.toString() ?? '',
    longitude: s.longitude?.toString() ?? '',
    radiusM: String(s.radiusM),
    maxAccuracyM: String(s.maxAccuracyM),
    maxLocationAgeS: String(s.maxLocationAgeS),
    checkInOpens: s.checkInOpens,
    checkInCloses: s.checkInCloses,
    lateAfter: s.lateAfter ?? '',
    checkInDays: s.checkInDays,
  });
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form, v: string | number[]) => setForm(f => ({ ...f, [k]: v }));

  const useHere = async () => {
    setLocating(true);
    try {
      const pos = await getPreciseLocation(20, 25000);
      setForm(f => ({ ...f, latitude: pos.coords.latitude.toFixed(7), longitude: pos.coords.longitude.toFixed(7) }));
      if (pos.coords.accuracy > 30) onError(`This reading is only accurate to ±${Math.round(pos.coords.accuracy)} m. For best results do this outdoors at the institute, or type the coordinates from a map.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not read your location.');
    } finally {
      setLocating(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const input: SettingsInput = {
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      radiusM: Number(form.radiusM),
      maxAccuracyM: Number(form.maxAccuracyM),
      maxLocationAgeS: Number(form.maxLocationAgeS),
      timezone: s.timezone,
      checkInOpens: form.checkInOpens,
      checkInCloses: form.checkInCloses,
      lateAfter: form.lateAfter || null,
      checkInDays: form.checkInDays,
    };
    if (!form.latitude.trim() || !form.longitude.trim() || Number.isNaN(input.latitude) || Number.isNaN(input.longitude)) {
      onError("Enter the institute's latitude and longitude, or use your current location.");
      return;
    }
    setSaving(true);
    try {
      const res = await saveAttendanceSettings(input);
      onSaved(res.data, res.message);
    } catch (err) {
      const fields = err instanceof QrApiError ? Object.values(err.fieldErrors).flat() : [];
      onError(fields.length ? fields.join(' ') : errorText(err, 'Could not save the settings.'));
    } finally {
      setSaving(false);
    }
  };

  const hasPoint = form.latitude && form.longitude && !Number.isNaN(Number(form.latitude)) && !Number.isNaN(Number(form.longitude));

  return (
    <form onSubmit={save} className={`${CARD} p-5 lg:col-span-3 space-y-4`}>
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]"><MapPin className="w-4 h-4 text-gold-ink" /> Institute location and rules</div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={LABEL} htmlFor="att-lat">Latitude *</label>
          <input id="att-lat" className={INPUT} inputMode="decimal" value={form.latitude} onChange={e => set('latitude', e.target.value)} placeholder="e.g. 8.9950000" />
        </div>
        <div>
          <label className={LABEL} htmlFor="att-lng">Longitude *</label>
          <input id="att-lng" className={INPUT} inputMode="decimal" value={form.longitude} onChange={e => set('longitude', e.target.value)} placeholder="e.g. 38.7900000" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void useHere()} disabled={locating} className="px-3 py-2 rounded-md bg-hover hover:bg-hover-strong text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 disabled:opacity-60">
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />} Use my current location
        </button>
        {hasPoint && (
          <a href={`https://www.openstreetmap.org/?mlat=${form.latitude}&mlon=${form.longitude}#map=18/${form.latitude}/${form.longitude}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-gold-ink underline">
            Check on the map
          </a>
        )}
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={LABEL} htmlFor="att-radius">Radius (m)</label>
          <input id="att-radius" className={INPUT} type="number" min={20} max={5000} value={form.radiusM} onChange={e => set('radiusM', e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="att-acc">Max GPS error (m)</label>
          <input id="att-acc" className={INPUT} type="number" min={5} max={500} value={form.maxAccuracyM} onChange={e => set('maxAccuracyM', e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="att-age">Max reading age (s)</label>
          <input id="att-age" className={INPUT} type="number" min={10} max={600} value={form.maxLocationAgeS} onChange={e => set('maxLocationAgeS', e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={LABEL} htmlFor="att-open">Opens</label>
          <input id="att-open" className={INPUT} type="time" value={form.checkInOpens} onChange={e => set('checkInOpens', e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="att-close">Closes</label>
          <input id="att-close" className={INPUT} type="time" value={form.checkInCloses} onChange={e => set('checkInCloses', e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="att-late">Late after</label>
          <input id="att-late" className={INPUT} type="time" value={form.lateAfter} onChange={e => set('lateAfter', e.target.value)} />
        </div>
      </div>
      <div>
        <span className={LABEL}>Check-in days</span>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map(([d, name]) => {
            const on = form.checkInDays.includes(d);
            return (
              <button key={d} type="button" aria-pressed={on}
                onClick={() => set('checkInDays', on ? form.checkInDays.filter(x => x !== d) : [...form.checkInDays, d].sort())}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${on ? 'bg-gold text-black border-gold' : 'bg-[var(--bg-input)] border-[var(--border-default)] text-[var(--text-secondary)]'}`}>
                {name}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed flex items-start gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" />
        A check-in is accepted only within the radius of this point, with a GPS reading at least this accurate and this recent, during these hours ({s.timezone}). Readings that are missing, too rough, too old, from the future or jumping impossibly far are refused and logged.
      </p>
      <button type="submit" disabled={saving} className="w-full py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 flex items-center justify-center gap-1.5 disabled:opacity-60">
        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />} Save location and rules
      </button>
    </form>
  );
}

function CheckInLog({ refreshKey }: { refreshKey: string }) {
  const [date, setDate] = useState(todayLocal());
  const [result, setResult] = useState<'' | 'accepted' | 'rejected'>('');
  const [rows, setRows] = useState<CheckInLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listCheckIns({ date: date || undefined, result: result || undefined }));
      setError('');
    } catch (e) {
      setError(errorText(e, 'Could not load the check-in log.'));
    } finally {
      setLoading(false);
    }
  }, [date, result]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  return (
    <div className={`${CARD} overflow-x-auto`}>
      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-default)]">
        <span className="text-sm font-semibold text-[var(--text-primary)]">Check-in log</span>
        <div className="flex items-center gap-2">
          <input aria-label="Date" type="date" value={date} onChange={e => setDate(e.target.value)} className="p-1.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]" />
          <select aria-label="Result" value={result} onChange={e => setResult(e.target.value as typeof result)} className="p-1.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)]">
            <option value="">All</option><option value="accepted">Accepted</option><option value="rejected">Refused</option>
          </select>
          <button onClick={() => void load()} aria-label="Refresh log" className="p-1.5 rounded-md bg-hover hover:bg-hover-strong"><RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>
      {error && <p className="px-4 py-2 text-xs text-danger">{error}</p>}
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
            <th className="p-3">Time</th><th className="p-3">Student</th><th className="p-3">Result</th><th className="p-3 hidden md:table-cell">Distance</th><th className="p-3 hidden md:table-cell">GPS error</th><th className="p-3 hidden lg:table-cell">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map(r => (
            <tr key={r.id} title={r.message}>
              <td className="p-3 font-mono text-[var(--text-secondary)] whitespace-nowrap">{new Date(r.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
              <td className="p-3"><span className="font-semibold text-[var(--text-primary)]">{r.studentName ?? 'Unknown account'}</span>{r.studentId && <span className="block text-[11px] font-mono text-[var(--text-muted)]">{r.studentId}</span>}</td>
              <td className="p-3">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${r.result === 'accepted' ? 'bg-emerald-500/20 text-success' : 'bg-red-500/15 text-danger'}`}>
                  {r.result === 'accepted' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}{REASON_LABEL[r.reason] ?? r.reason}
                </span>
              </td>
              <td className="p-3 font-mono hidden md:table-cell">{r.distanceM == null ? '—' : r.distanceM >= 1000 ? `${(r.distanceM / 1000).toFixed(1)} km` : `${Math.round(r.distanceM)} m`}</td>
              <td className="p-3 font-mono hidden md:table-cell">{r.accuracyM == null ? '—' : `±${Math.round(r.accuracyM)} m`}</td>
              <td className="p-3 text-[var(--text-secondary)] hidden lg:table-cell max-w-xs truncate">{r.message}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">{loading ? 'Loading…' : 'No check-in attempts for this day.'}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
