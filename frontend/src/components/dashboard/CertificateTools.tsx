/**
 * Certificate tools for the admin's Certificates page: the exact PDF preview with download and
 * print, issuing certificates to graduates, and revoking / reissuing one.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Award, CheckCircle2, Download, Loader2, Printer, RefreshCw, ShieldX, X } from 'lucide-react';
import { AdmissionsApiError, hasServerSession } from '../../data/admissionsApi';
import {
  type Certificate, type EligibleGraduate, certificateVerifyUrl, getMyCertificates, issueCertificates, logCertificateActivity,
  reissueCertificate, revokeCertificate,
} from '../../data/certificatesApi';
import { type CertificateData, certificatePreviewUrl, downloadCertificate, printCertificate } from '../../utils/certificatePdf';
import { DetailPanel } from './DetailPanel';
import { listAssessments } from '../../data/assessmentsApi';
import { loadMyPhoto, loadStudentPhotoHiRes } from '../../data/idCardsApi';
import {
  type TranscriptAssessment, type TranscriptData, downloadTranscript, printTranscript, transcriptPreviewUrl,
} from '../../utils/transcriptPdf';

const errorText = (e: unknown, fallback: string) =>
  e instanceof AdmissionsApiError ? (Object.values(e.fieldErrors ?? {})[0]?.[0] ?? e.message) : fallback;

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ── Preview, download, print ──────────────────────────────────────────────────

/** Whose photo goes on the document: a student's (admin), or the signed-in student's own. */
export type PhotoSource = { studentId?: string | null; mine?: boolean } | null | undefined;

/** The student's photo for a PDF: undefined while loading, null when there is none. */
function usePdfPhoto(source: PhotoSource): string | null | undefined {
  const key = source?.mine ? 'mine' : source?.studentId ?? '';
  const [photo, setPhoto] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!key || !hasServerSession()) { setPhoto({ key, url: null }); return; }
    let alive = true;
    (key === 'mine' ? loadMyPhoto() : loadStudentPhotoHiRes(key))
      .then(url => alive && setPhoto({ key, url }))
      .catch(() => alive && setPhoto({ key, url: null })); // no photo rather than no document
    return () => { alive = false; };
  }, [key]);
  return photo && photo.key === key ? photo.url : undefined;
}

/** Any of our PDFs shown exactly as it prints, with Download and Print. */
function PdfPreviewDialog({ label, heading, subheading, aspect, makeUrl, download, print, valid = true, invalidReason, note, loading, failure, onDone, onClose }: {
  label: string;
  heading: string;
  subheading: string;
  aspect: 'landscape' | 'portrait';
  makeUrl: (() => Promise<string>) | null;
  download: () => Promise<void>;
  print: () => Promise<void>;
  valid?: boolean;
  invalidReason?: string;
  note: string;
  /** Data for the PDF is still loading. */
  loading?: string;
  /** Data for the PDF could not be loaded. */
  failure?: string;
  onDone?: (mode: 'print' | 'download') => void;
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'print' | 'download'>('');

  useEffect(() => {
    setUrl(null);
    if (!valid || !makeUrl) return;
    let alive = true;
    let made: string | null = null;
    makeUrl()
      .then(u => { made = u; if (alive) setUrl(u); else URL.revokeObjectURL(u); })
      .catch(() => alive && setError('The preview could not be made.'));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [makeUrl, valid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const run = async (mode: 'print' | 'download') => {
    setBusy(mode);
    setError('');
    try {
      await (mode === 'print' ? print : download)();
      onDone?.(mode);
    } catch {
      setError(mode === 'print' ? 'Printing could not start. Try Download and print the PDF.' : 'The PDF could not be made.');
    } finally {
      setBusy('');
    }
  };

  const ready = valid && !!makeUrl && !loading && !failure;
  return (
    <div className="fixed inset-0 z-50 bg-overlay backdrop-blur-md flex items-center justify-center p-3 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-label={label}
        onClick={e => e.stopPropagation()}
        className={`w-full ${aspect === 'landscape' ? 'max-w-5xl' : 'max-w-3xl'} max-h-full flex flex-col bg-[var(--bg-panel)] border border-gold/40 rounded-lg shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[var(--border-default)]">
          <div className="min-w-0">
            <p className="font-mono text-[10px] text-gold-ink font-bold">{subheading}</p>
            <h3 className="font-serif font-bold text-[var(--text-primary)] truncate">{heading}</h3>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 bg-inset p-3 sm:p-5 flex items-center justify-center">
          {!valid ? (
            <div className="max-w-md text-center space-y-2 py-16">
              <ShieldX className="w-10 h-10 text-danger mx-auto" />
              <p className="font-bold text-[var(--text-primary)]">This certificate is no longer valid</p>
              <p className="text-xs text-[var(--text-secondary)]">{invalidReason ?? 'It cannot be printed or downloaded. Its QR code shows it as not valid.'}</p>
            </div>
          ) : failure ? (
            <p className="text-sm text-danger flex items-center gap-2 py-16"><AlertTriangle className="w-4 h-4" /> {failure}</p>
          ) : loading ? (
            <p className="text-sm text-[var(--text-secondary)] flex items-center gap-2 py-16"><Loader2 className="w-4 h-4 animate-spin" /> {loading}</p>
          ) : url ? (
            // The real PDF, so what you see is exactly what prints.
            <iframe
              title={label}
              src={`${url}#toolbar=0&navpanes=0&view=Fit`}
              className={`w-full rounded border border-[var(--border-default)] bg-white ${aspect === 'landscape' ? 'aspect-[297/210] max-h-[70vh]' : 'h-[72vh]'}`}
            />
          ) : error ? (
            <p className="text-sm text-danger flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {error}</p>
          ) : (
            <p className="text-sm text-[var(--text-secondary)] flex items-center gap-2 py-16"><Loader2 className="w-4 h-4 animate-spin" /> Preparing the document…</p>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-default)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[var(--text-muted)]">{note}</p>
          <div className="flex gap-2">
            {error && url && <span className="text-xs text-danger self-center">{error}</span>}
            <button
              disabled={!ready || !!busy}
              onClick={() => void run('download')}
              className="px-4 py-2 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download PDF
            </button>
            <button
              disabled={!ready || !!busy}
              onClick={() => void run('print')}
              className="px-4 py-2 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy === 'print' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Shows the certificate exactly as it prints (the real PDF), with Download and Print.
 * A certificate that is no longer valid is never offered for printing.
 */
export function CertificatePreviewDialog({ data: base, photoOf, valid = true, invalidReason, trackAs, onClose }: {
  data: CertificateData;
  /** Put this student's photo on the certificate. */
  photoOf?: PhotoSource;
  valid?: boolean;
  invalidReason?: string;
  /** Record prints and downloads against this certificate number (live mode). */
  trackAs?: { number: string; asStudent?: boolean };
  onClose: () => void;
}) {
  const photo = usePdfPhoto(photoOf);
  const data = useMemo(() => ({ ...base, photo: photo ?? null }), [base, photo]);
  const makeUrl = useCallback(() => certificatePreviewUrl(data), [data]);
  return (
    <PdfPreviewDialog
      label={`Certificate ${data.number}`}
      subheading={data.number}
      heading={`${data.holderName} · ${data.programName}`}
      aspect="landscape"
      makeUrl={makeUrl}
      download={() => downloadCertificate(data)}
      print={() => printCertificate(data)}
      valid={valid}
      invalidReason={invalidReason}
      loading={photo === undefined ? 'Loading the photo…' : undefined}
      note="A4 landscape · print at 100% (“Actual size”) on white or cream paper."
      onDone={mode => { if (trackAs) void logCertificateActivity(trackAs.number, mode, trackAs.asStudent); }}
      onClose={onClose}
    />
  );
}

/**
 * The student's academic transcript in the certificate style, from their real assessments
 * (live mode) or the given sample results (demo).
 */
export function TranscriptDialog({ student: studentProp, certificate: certificateProp, sampleAssessments: sampleProp, ownCertificate = false, onClose }: {
  student: TranscriptData['student'];
  certificate?: TranscriptData['certificate'];
  /** Results to show instead of loading them (the demo, or a student's own already-loaded results). */
  sampleAssessments?: TranscriptAssessment[];
  /** The signed-in student's own transcript: add their valid certificate's QR code and own photo. */
  ownCertificate?: boolean;
  onClose: () => void;
}) {
  const photo = usePdfPhoto(ownCertificate ? { mine: true } : { studentId: studentProp.id });
  // What the transcript shows is fixed when it opens (the parent re-renders with new objects).
  const [student] = useState(studentProp);
  const [certificate] = useState(certificateProp);
  const [sampleAssessments] = useState(sampleProp);
  const [myCert, setMyCert] = useState<TranscriptData['certificate'] | undefined>(ownCertificate && hasServerSession() ? undefined : null);
  useEffect(() => {
    if (!ownCertificate || !hasServerSession()) return;
    let alive = true;
    getMyCertificates()
      .then(r => {
        const c = r.data.find(x => x.verifyToken);
        if (alive) setMyCert(c?.verifyToken ? { number: c.number, verifyUrl: certificateVerifyUrl(c.verifyToken) } : null);
      })
      .catch(() => alive && setMyCert(null));
    return () => { alive = false; };
  }, [ownCertificate]);

  const [assessments, setAssessments] = useState<TranscriptAssessment[] | null>(sampleAssessments ?? null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (sampleAssessments) return;
    let alive = true;
    listAssessments()
      .then(rows => alive && setAssessments(rows.filter(r => r.studentId === student.id).map(r => ({
        unit: r.unit, date: r.date, score: r.score, maxScore: r.maxScore, percent: r.percent, competency: r.competency,
      }))))
      .catch(() => alive && setError('The assessments could not be loaded.'));
    return () => { alive = false; };
  }, [student.id, sampleAssessments]);

  const cert = ownCertificate ? myCert : certificate ?? null;
  const data = useMemo(
    (): TranscriptData | null => (assessments && cert !== undefined && photo !== undefined ? { student, assessments, certificate: cert, photo } : null),
    [student, assessments, cert, photo],
  );
  const makeUrl = useMemo(() => (data ? () => transcriptPreviewUrl(data) : null), [data]);

  return (
    <PdfPreviewDialog
      label={`Transcript ${student.id}`}
      subheading={student.id}
      heading={`Academic Transcript · ${student.name}`}
      aspect="portrait"
      makeUrl={makeUrl}
      download={() => (data ? downloadTranscript(data) : Promise.resolve())}
      print={() => (data ? printTranscript(data) : Promise.resolve())}
      loading={!data ? 'Loading the assessments…' : undefined}
      failure={error || undefined}
      note="A4 portrait · print at 100% (“Actual size”). Built from the student's recorded assessments."
      onClose={onClose}
    />
  );
}

// ── Issue certificates to graduates ───────────────────────────────────────────

export function IssueCertificatesPanel({ open, eligible, grades, onClose, onIssued }: {
  open: boolean;
  eligible: EligibleGraduate[];
  grades: string[];
  onClose: () => void;
  onIssued: (issued: Certificate[], message: string) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [completionDate, setCompletionDate] = useState(todayLocal);
  const [grade, setGrade] = useState(''); // '' = from each student's competency
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState<{ studentId: string; message: string }[]>([]);

  useEffect(() => {
    if (open) { setSelected(new Set()); setError(''); setSkipped([]); setCompletionDate(todayLocal()); setGrade(''); }
  }, [open]);

  const allSelected = eligible.length > 0 && eligible.every(s => selected.has(s.id));
  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const submit = async () => {
    setError('');
    if (!selected.size) { setError('Choose at least one graduate.'); return; }
    if (!completionDate || completionDate > todayLocal()) { setError('Choose a completion date that is not in the future.'); return; }
    setSaving(true);
    try {
      const res = await issueCertificates([...selected], completionDate, grade || null);
      setSkipped(res.skipped);
      onIssued(res.data, res.message);
      if (!res.skipped.length) onClose();
    } catch (e) {
      setError(errorText(e, 'The certificates could not be issued.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DetailPanel
      open={open}
      onClose={onClose}
      label="Issue certificates"
      footer={(
        <div className="flex gap-2">
          <button onClick={onClose} className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs">Cancel</button>
          <button
            onClick={() => void submit()}
            disabled={saving || !selected.size}
            className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
            Issue {selected.size > 1 ? `${selected.size} certificates` : 'certificate'}
          </button>
        </div>
      )}
    >
      <div className="space-y-5">
        <div>
          <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">Issue certificates</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Graduates without a valid certificate. Each gets a unique certificate number and a QR code that anyone can scan to check it.
            Name, program and duration come from the student's record.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Completion date *</span>
            <input type="date" max={todayLocal()} value={completionDate} onChange={e => setCompletionDate(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold" />
          </label>
          <label className="text-xs space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Grade</span>
            <select value={grade} onChange={e => setGrade(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold">
              <option value="">From each student's competency</option>
              {grades.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
        </div>

        {eligible.length === 0 ? (
          <div className="p-6 rounded-md bg-inset text-center text-xs text-[var(--text-muted)] space-y-1">
            <CheckCircle2 className="w-6 h-6 mx-auto text-success" />
            <p>Every graduate already has a certificate.</p>
            <p>A student appears here once their status is set to <b>Graduated</b> in Students.</p>
          </div>
        ) : (
          <div className="rounded-md border border-[var(--border-default)] divide-y divide-[var(--border-subtle)]">
            <label className="flex items-center gap-3 px-3 py-2 bg-inset text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(eligible.map(s => s.id)))} className="accent-[var(--gold)]" />
              Select all ({eligible.length})
            </label>
            {eligible.map(s => (
              <label key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-xs cursor-pointer hover:bg-hover">
                <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} className="accent-[var(--gold)]" />
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-[var(--text-primary)] truncate">{s.name}</span>
                  <span className="block text-[var(--text-secondary)] truncate">{s.program}{s.duration ? ` · ${s.duration}` : ''}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block font-mono text-[10px] text-gold-ink">{s.id}</span>
                  <span className="block text-[10px] text-[var(--text-muted)]">{grade || s.suggestedGrade}</span>
                </span>
              </label>
            ))}
          </div>
        )}

        {error && <p className="text-xs text-danger flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> {error}</p>}
        {skipped.length > 0 && (
          <div className="p-3 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs space-y-1">
            <p className="font-bold">Not issued:</p>
            {skipped.map(s => <p key={s.studentId}>{s.message}</p>)}
          </div>
        )}
      </div>
    </DetailPanel>
  );
}

// ── Revoke / reissue (inside the certificate details panel) ───────────────────

export function CertificateStatusActions({ cert, onChanged }: {
  cert: Certificate;
  onChanged: (message: string, newNumber?: string) => void;
}) {
  const [mode, setMode] = useState<'' | 'revoke' | 'reissue'>('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setMode(''); setReason(''); setError(''); }, [cert.number]);

  const statusLine = useMemo(() => {
    if (cert.status === 'issued') return null;
    const when = cert.revokedAt ? new Date(cert.revokedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    return cert.status === 'replaced'
      ? `Replaced${cert.replacedBy ? ` by ${cert.replacedBy}` : ''}${when ? ` on ${when}` : ''}${cert.revokedBy ? ` by ${cert.revokedBy}` : ''}.`
      : `Revoked${when ? ` on ${when}` : ''}${cert.revokedBy ? ` by ${cert.revokedBy}` : ''}.`;
  }, [cert]);

  const submit = async () => {
    setError('');
    if (mode === 'revoke' && reason.trim().length < 3) { setError('Give a reason (at least 3 characters).'); return; }
    setBusy(true);
    try {
      if (mode === 'revoke') {
        const res = await revokeCertificate(cert.number, reason.trim());
        onChanged(res.message);
      } else {
        const res = await reissueCertificate(cert.number, reason);
        onChanged(res.message, res.data.number);
      }
      setMode('');
      setReason('');
    } catch (e) {
      setError(errorText(e, 'That did not work. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (cert.status !== 'issued') {
    return (
      <div className="p-4 rounded-md border border-red-500/30 bg-red-500/10 text-xs space-y-1">
        <p className="font-bold text-danger flex items-center gap-1.5"><ShieldX className="w-4 h-4" /> Not valid</p>
        <p className="text-[var(--text-secondary)]">{statusLine}</p>
        {cert.revokeReason && <p className="text-[var(--text-secondary)]">Reason: {cert.revokeReason}</p>}
        <p className="text-[var(--text-muted)]">Its QR code shows it as not valid, and it can no longer be printed.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {!mode ? (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setMode('reissue')} className="px-3 py-2 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Reissue
          </button>
          <button onClick={() => setMode('revoke')} className="px-3 py-2 rounded-md border border-red-500/40 text-danger hover:bg-red-500/10 font-semibold text-xs flex items-center gap-1.5">
            <ShieldX className="w-3.5 h-3.5" /> Revoke
          </button>
        </div>
      ) : (
        <div className="p-3 rounded-md bg-inset space-y-2 text-xs">
          <p className="text-[var(--text-secondary)]">
            {mode === 'revoke'
              ? 'Revoking makes this certificate invalid: its QR code will show "Not a valid certificate". This cannot be undone.'
              : "Reissuing makes a new certificate (new number and QR code) from the student's current record, for example after a name correction. This one stops being valid."}
          </p>
          <input
            value={reason}
            onChange={e => setReason(e.target.value)}
            maxLength={255}
            placeholder={mode === 'revoke' ? 'Reason (required), e.g. Issued in error' : 'Reason (optional), e.g. Name corrected'}
            className="w-full px-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
          />
          {error && <p className="text-danger">{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => { setMode(''); setError(''); }} className="px-3 py-1.5 rounded-md bg-hover font-semibold">Cancel</button>
            <button
              onClick={() => void submit()}
              disabled={busy}
              className={`px-3 py-1.5 rounded-md font-bold flex items-center gap-1.5 disabled:opacity-50 ${mode === 'revoke' ? 'bg-red-600 text-white hover:bg-red-500' : 'bg-gold text-black hover:bg-gold-light'}`}
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'revoke' ? 'Revoke certificate' : 'Reissue certificate'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── The student's own certificate (Overview) ──────────────────────────────────

/** The signed-in student's valid certificate(s), with View / Download / Print. Hidden until relevant. */
export function MyCertificateCard() {
  const [state, setState] = useState<{ certs: Certificate[]; graduated: boolean } | null>(null);
  const [open, setOpen] = useState<Certificate | null>(null);

  useEffect(() => {
    if (!hasServerSession()) return;
    let alive = true;
    const load = () => getMyCertificates().then(r => alive && setState({ certs: r.data, graduated: r.graduated })).catch(() => {});
    load();
    window.addEventListener('focus', load);
    return () => { alive = false; window.removeEventListener('focus', load); };
  }, []);

  const data = useMemo((): CertificateData | null => open && {
    number: open.number, holderName: open.holderName, programName: open.programName, programDuration: open.programDuration,
    completionDate: open.completionDate, issuedAt: open.issuedAt, grade: open.grade,
    verifyUrl: open.verifyToken ? certificateVerifyUrl(open.verifyToken) : '',
  }, [open]);

  if (!state || (!state.certs.length && !state.graduated)) return null;

  return (
    <>
      {state.certs.length === 0 ? (
        <div className="p-4 rounded-lg bg-[var(--bg-panel)] border border-gold/30 flex items-center gap-3 text-xs">
          <Award className="w-6 h-6 text-gold-ink shrink-0" />
          <div>
            <p className="font-bold text-[var(--text-primary)]">Congratulations on graduating!</p>
            <p className="text-[var(--text-secondary)]">Your certificate is being prepared. It will appear here as soon as the institute issues it.</p>
          </div>
        </div>
      ) : state.certs.map(c => (
        <div key={c.number} className="p-4 sm:p-5 rounded-lg bg-[var(--bg-panel)] border border-gold/50 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-12 h-12 rounded-md bg-gold/15 text-gold-ink flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-mono text-[10px] text-gold-ink font-bold">{c.number}</p>
            <p className="font-serif font-bold text-[var(--text-primary)]">Certificate of Completion · {c.programName}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {c.grade ? `${c.grade} · ` : ''}Completed {new Date(`${c.completionDate}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <button onClick={() => setOpen(c)} className="px-4 py-2 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light flex items-center justify-center gap-1.5">
            <Download className="w-4 h-4" /> View &amp; download
          </button>
        </div>
      ))}
      {open && data && (
        <CertificatePreviewDialog data={data} photoOf={{ mine: true }} trackAs={{ number: open.number, asStudent: true }} onClose={() => setOpen(null)} />
      )}
    </>
  );
}
