import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Camera, CheckCircle2, Download, Eye, History, IdCard as IdCardIcon, Loader2, Printer, RefreshCw, Search, Trash2, X,
} from 'lucide-react';
import { AdmissionsApiError } from '../../data/admissionsApi';
import {
  deleteStudentPhoto, forgetStudentPhoto, generateMissingIdCards, getIdCardHistory, listIdCards, loadStudentPhoto, logIdCardActivity,
  regenerateIdCard, uploadStudentPhoto, type IdCard, type IdCardRow, type IdCardSummary,
} from '../../data/idCardsApi';
import { instituteInfo } from '../../data/instituteData';
import {
  CARD_H, CARD_W, CREAM, GOLD, GOLD_LIGHT, INK, MUTED, cardQrText, downloadIdCards, formatIssued, initials, printIdCards, statusColor,
  type CardData, type CardLayout,
} from '../../utils/idCardPdf';

// v2: the default became real-size cards on A4 (a card-size page was stretched to fill the paper).
const LAYOUT_KEY = 'dare_id_card_layout_v2';
const BULK_LIMIT = 200;

const rgb = (c: readonly number[]) => `rgb(${c.join(',')})`;
const errorText = (e: unknown) => (e instanceof AdmissionsApiError || e instanceof Error ? e.message : 'Something went wrong.');
const shortDate = (iso: string | null) => (iso ? formatIssued(iso) : '—');

/** Photos for these rows (null where a student has none or it could not be loaded). */
async function withPhotos(rows: IdCardRow[]): Promise<CardData[]> {
  return Promise.all(rows.filter(r => r.card).map(async r => ({
    student: r.student,
    card: r.card!,
    photo: r.student.hasPhoto ? await loadStudentPhoto(r.student.id, r.student.photoKey).catch(() => null) : null,
  })));
}

// ── On-screen card (same layout and measurements as the PDF) ──────────────────

function useQr(text: string) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    import('qrcode')
      .then(({ default: QR }) => QR.toDataURL(text, { margin: 0, width: 240, errorCorrectionLevel: 'M' }))
      .then(url => { if (live) setSrc(url); })
      .catch(() => { if (live) setSrc(null); });
    return () => { live = false; };
  }, [text]);
  return src;
}

/** A card drawn at `k` pixels per millimetre. */
export function IdCardPreview({ data, side, k = 4 }: { data: CardData; side: 'front' | 'back'; k?: number }) {
  const mm = (v: number) => v * k;
  const pt = (v: number) => v * 0.3528 * k; // font size in points → pixels
  const qr = useQr(cardQrText(data));
  const { student, card, photo } = data;
  const box = (x: number, y: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ position: 'absolute', left: mm(x), top: mm(y), ...extra });
  const sans = 'Helvetica, Arial, sans-serif';

  const shell: React.CSSProperties = {
    position: 'relative', width: mm(CARD_W), height: mm(CARD_H), background: '#fff', overflow: 'hidden', fontFamily: sans,
    borderRadius: mm(3.2), boxShadow: '0 1px 2px rgba(0,0,0,.12), 0 8px 24px rgba(0,0,0,.12)', color: rgb(INK), lineHeight: 1,
  };

  if (side === 'back') {
    return (
      <div style={shell} aria-label={`Back of ID card ${card.cardNumber}`}>
        <div style={box(0, 0, { width: mm(CARD_W), height: mm(7), background: rgb(INK) })} />
        <div style={box(0, 7, { width: mm(CARD_W), height: mm(0.6), background: rgb(GOLD_LIGHT) })} />
        <div style={box(4.5, 2.2, { color: '#fff', fontWeight: 700, fontSize: pt(6) })}>DARE BEAUTY INSTITUTE</div>
        <div style={box(0, 2.6, { right: mm(3.5), left: 'auto', color: rgb(GOLD_LIGHT), fontSize: pt(4.4), letterSpacing: mm(0.2) })}>STUDENT IDENTITY CARD</div>
        <div style={box(4.5, 9.8, { width: mm(55), fontSize: pt(4.5), color: '#3c3c3c', lineHeight: 1.3 })}>
          <div style={{ fontWeight: 700, color: rgb(INK), letterSpacing: mm(0.2), fontSize: pt(4.6), marginBottom: mm(0.9) }}>TERMS OF USE</div>
          This card is the property of Dare Beauty Institute. It identifies the holder as a registered student, must be carried on institute
          premises and shown on request, and is not transferable. Report a lost card to the office immediately.
          <div style={{ fontWeight: 700, color: rgb(INK), letterSpacing: mm(0.2), fontSize: pt(4.6), margin: `${mm(1.6)}px 0 ${mm(0.9)}px` }}>IF FOUND, PLEASE RETURN TO</div>
          {instituteInfo.locationEn}<br />
          Tel {instituteInfo.phonePrimary} • {instituteInfo.email}
        </div>
        {qr && <img src={qr} alt="" style={box(CARD_W - 3.5 - 19, 10, { width: mm(19), height: mm(19) })} />}
        <div style={box(CARD_W - 3.5 - 19, 30, { width: mm(19), textAlign: 'center', fontFamily: 'Courier New, monospace', fontWeight: 700, fontSize: pt(4.6) })}>{card.cardNumber}</div>
        <div style={box(4.5, CARD_H - 8.5, { width: mm(29.5), borderTop: `${Math.max(1, mm(0.2))}px solid #969696` })} />
        <div style={box(4.5, CARD_H - 7.6, { fontSize: pt(4.2), color: rgb(MUTED) })}>Authorized signature</div>
        <div style={box(0, CARD_H - 7.6, { left: 'auto', right: mm(3.5), fontSize: pt(4.2), color: rgb(MUTED) })}>Valid for academic year {card.academicYear}</div>
        <div style={box(0, CARD_H - 1, { width: mm(CARD_W), height: mm(1), background: rgb(GOLD_LIGHT) })} />
      </div>
    );
  }

  const label: React.CSSProperties = { fontSize: pt(4.2), color: rgb(MUTED), letterSpacing: mm(0.2), marginBottom: mm(0.9) };
  return (
    <div style={shell} aria-label={`Front of ID card ${card.cardNumber}`}>
      <div style={box(0, 0, { width: mm(CARD_W), height: mm(12.5), background: rgb(INK) })} />
      <div style={box(0, 12.5, { width: mm(CARD_W), height: mm(0.7), background: rgb(GOLD_LIGHT) })} />
      <img src="/images/dareLogo.jpeg" alt="" style={box(2.6, 1.75, { width: mm(9), height: mm(9) })} />
      <div style={box(13.6, 3.2, { color: '#fff', fontWeight: 700, fontSize: pt(8.2) })}>DARE BEAUTY INSTITUTE</div>
      <div style={box(13.6, 7.9, { color: rgb(GOLD_LIGHT), fontSize: pt(4.6), letterSpacing: mm(0.25) })}>HAIR &amp; BEAUTY TRAINING</div>
      <div style={box(0, 4.2, { left: 'auto', right: mm(3.5), color: rgb(GOLD_LIGHT), fontWeight: 700, fontSize: pt(5), letterSpacing: mm(0.2) })}>STUDENT ID CARD</div>
      <div style={box(0, 7.9, { left: 'auto', right: mm(3.5), color: '#fff', fontSize: pt(4.6) })}>{card.academicYear}</div>

      <div style={box(4.5, 16, { width: mm(20), height: mm(26.7), background: rgb(CREAM), outline: `${Math.max(1, mm(0.35))}px solid ${rgb(GOLD)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' })}>
        {photo
          ? <img src={photo} alt={student.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <span style={{ color: rgb(GOLD), fontWeight: 700, fontSize: pt(15) }}>{initials(student.name)}</span>}
      </div>

      <div style={box(28.5, 15.8, { width: mm(CARD_W - 28.5 - 3.5) })}>
        <div style={{ fontWeight: 700, fontSize: pt(9), lineHeight: 1.12, textTransform: 'uppercase', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{student.name}</div>
        <div style={{ marginTop: mm(2.2) }}>
          <div style={label}>STUDENT ID</div>
          <div style={{ fontFamily: 'Courier New, monospace', fontWeight: 700, fontSize: pt(8) }}>{student.id}</div>
        </div>
        <div style={{ marginTop: mm(2.1) }}>
          <div style={label}>PROGRAM</div>
          <div style={{ fontWeight: 700, fontSize: pt(6.2), lineHeight: 1.15, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{student.program}</div>
        </div>
        <div style={{ marginTop: mm(2.1), display: 'flex' }}>
          <div style={{ width: mm(26) }}>
            <div style={label}>ACADEMIC YEAR</div>
            <div style={{ fontWeight: 700, fontSize: pt(6.6) }}>{card.academicYear}</div>
          </div>
          <div>
            <div style={label}>STATUS</div>
            <span style={{ display: 'inline-block', background: rgb(statusColor(student.status)), color: '#fff', fontWeight: 700, fontSize: pt(4.8), padding: `${mm(0.55)}px ${mm(1.5)}px`, borderRadius: mm(0.8) }}>
              {student.status.toUpperCase()}
            </span>
          </div>
        </div>
      </div>

      <div style={box(0, CARD_H - 6.5, { width: mm(CARD_W), height: mm(5.5), background: rgb(CREAM) })} />
      <div style={box(4.5, CARD_H - 5, { fontSize: pt(4.4), color: rgb(MUTED) })}>Card No. {card.cardNumber}</div>
      <div style={box(0, CARD_H - 5, { left: 'auto', right: mm(3.5), fontSize: pt(4.4), color: rgb(MUTED) })}>Issued {formatIssued(card.issuedAt)}</div>
      <div style={box(0, CARD_H - 1, { width: mm(CARD_W), height: mm(1), background: rgb(GOLD_LIGHT) })} />
    </div>
  );
}

// ── Preview / manage one card ──────────────────────────────────────────────────

function CardDialog({ row, layout, onClose, onChanged }: {
  row: IdCardRow;
  layout: CardLayout;
  onClose: () => void;
  onChanged: (row?: IdCardRow) => void;
}) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoState, setPhotoState] = useState<'loading' | 'ready' | 'error'>(row.student.hasPhoto ? 'loading' : 'ready');
  const [history, setHistory] = useState<IdCard[] | null>(null);
  const [busy, setBusy] = useState<'' | 'print' | 'download' | 'photo' | 'regenerate'>('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [regenOpen, setRegenOpen] = useState(false);
  const [reason, setReason] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const card = row.card;

  useEffect(() => {
    let live = true;
    if (!row.student.hasPhoto) { setPhoto(null); setPhotoState('ready'); return; }
    setPhotoState('loading');
    loadStudentPhoto(row.student.id, row.student.photoKey)
      .then(p => { if (live) { setPhoto(p); setPhotoState('ready'); } })
      .catch(() => { if (live) setPhotoState('error'); });
    return () => { live = false; };
  }, [row.student.id, row.student.hasPhoto, row.student.photoKey]);

  useEffect(() => {
    let live = true;
    getIdCardHistory(row.student.id).then(h => { if (live) setHistory(h); }).catch(() => { if (live) setHistory([]); });
    return () => { live = false; };
  }, [row.student.id, row.card?.cardNumber]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!card) return null;
  const data: CardData = { student: row.student, card, photo };

  const output = async (mode: 'print' | 'download') => {
    setBusy(mode);
    setNotice(null);
    try {
      await (mode === 'print' ? printIdCards : downloadIdCards)([data], layout);
      await logIdCardActivity([card.cardNumber], mode);
      onChanged();
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusy('');
    }
  };

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy('photo');
    setNotice(null);
    try {
      const res = await uploadStudentPhoto(row.student.id, file);
      forgetStudentPhoto(row.student.id);
      setNotice({ ok: true, text: res.message });
      onChanged({ ...row, student: { ...row.student, hasPhoto: true } });
      setPhoto(await loadStudentPhoto(row.student.id).catch(() => null));
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusy('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removePhoto = async () => {
    setBusy('photo');
    setNotice(null);
    try {
      await deleteStudentPhoto(row.student.id);
      forgetStudentPhoto(row.student.id);
      setPhoto(null);
      setNotice({ ok: true, text: 'Photo removed. The card shows the student\'s initials.' });
      onChanged({ ...row, student: { ...row.student, hasPhoto: false } });
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusy('');
    }
  };

  const regenerate = async () => {
    setBusy('regenerate');
    setNotice(null);
    try {
      const res = await regenerateIdCard(row.student.id, reason);
      setRegenOpen(false);
      setReason('');
      setNotice({ ok: true, text: res.message });
      onChanged(res.data);
    } catch (e) {
      setNotice({ ok: false, text: errorText(e) });
    } finally {
      setBusy('');
    }
  };

  const btn = 'px-3 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 disabled:opacity-50';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`ID card of ${row.student.name}`} onClick={e => e.stopPropagation()}
        className="w-full max-w-4xl bg-[var(--bg-panel)] border border-[var(--border-default)] rounded-lg shadow-xl">
        <div className="flex items-center justify-between gap-3 p-4 border-b border-[var(--border-default)]">
          <div className="min-w-0">
            <h3 className="font-bold text-[var(--text-primary)] truncate">{row.student.name}</h3>
            <p className="text-xs text-[var(--text-secondary)] font-mono">{row.student.id} · Card {card.cardNumber} · Version {card.version}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-2 rounded-md hover:bg-hover"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 space-y-4">
          {card.outdated && (
            <div className="flex items-start gap-2 p-3 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs text-[var(--text-primary)]">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>The student's name or program changed after this card was issued (issued as “{card.holderName}”, {card.programName ?? 'no program'}). The card shows the current details; regenerate it to issue a new card number for the corrected card.</span>
            </div>
          )}
          {notice && (
            <div className={`flex items-start gap-2 p-3 rounded-md border text-xs ${notice.ok ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-red-500/40 bg-red-500/10'} text-[var(--text-primary)]`}>
              {notice.ok ? <CheckCircle2 className="w-4 h-4 text-success shrink-0" /> : <AlertTriangle className="w-4 h-4 text-danger shrink-0" />}
              <span>{notice.text}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-5 p-4 rounded-md bg-inset overflow-x-auto">
            <div className="space-y-1.5">
              <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Front</p>
              <div className="relative">
                <IdCardPreview data={data} side="front" />
                {photoState === 'loading' && <Loader2 className="absolute left-[38px] top-[110px] w-5 h-5 animate-spin text-gold-ink" />}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Back</p>
              <IdCardPreview data={data} side="back" />
            </div>
          </div>
          {photoState === 'error' && <p className="text-xs text-danger">The photo could not be loaded; the card would print with initials. Close and open the card to try again.</p>}

          <div className="flex flex-wrap gap-2">
            <button onClick={() => output('download')} disabled={!!busy} className={`${btn} bg-gold text-black hover:bg-gold-light`}>
              {busy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download PDF
            </button>
            <button onClick={() => output('print')} disabled={!!busy} className={`${btn} bg-hover text-[var(--text-primary)] hover:bg-hover-strong`}>
              {busy === 'print' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Print
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => void choosePhoto(e.target.files?.[0])} />
            <button onClick={() => fileRef.current?.click()} disabled={!!busy} className={`${btn} bg-hover text-[var(--text-primary)] hover:bg-hover-strong`}>
              {busy === 'photo' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} {row.student.hasPhoto ? 'Change photo' : 'Add photo'}
            </button>
            {row.student.hasPhoto && (
              <button onClick={() => void removePhoto()} disabled={!!busy} className={`${btn} text-danger hover:bg-red-500/10`}>
                <Trash2 className="w-4 h-4" /> Remove photo
              </button>
            )}
            <button onClick={() => setRegenOpen(o => !o)} disabled={!!busy} className={`${btn} ml-auto border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-hover`}>
              <RefreshCw className="w-4 h-4" /> Regenerate card
            </button>
          </div>

          {regenOpen && (
            <div className="p-3 rounded-md border border-[var(--border-default)] space-y-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Issues a new card with a new card number. The current card ({card.cardNumber}) stops being valid. Use this for a lost or damaged card, or after correcting the student's details.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input value={reason} onChange={e => setReason(e.target.value)} maxLength={255} placeholder="Reason (e.g. card lost, name corrected)"
                  className="flex-1 px-3 py-2 rounded-md bg-inset border border-[var(--border-default)] text-xs text-[var(--text-primary)]" />
                <button onClick={() => void regenerate()} disabled={busy === 'regenerate'} className={`${btn} bg-gold text-black hover:bg-gold-light`}>
                  {busy === 'regenerate' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Issue new card
                </button>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-4 gap-2 text-xs">
            {[
              ['Issued', `${shortDate(card.issuedAt)} · ${card.issuedBy ?? 'Automatically'}`],
              ['Reason', card.issueReason === 'registration' ? 'New registration' : card.issueReason === 'backfill' ? 'Existing student' : 'Regenerated'],
              ['Printed', card.printCount ? `${card.printCount}× · last ${shortDate(card.lastPrintedAt)}` : 'Not yet'],
              ['Downloaded', card.downloadCount ? `${card.downloadCount}× · last ${shortDate(card.lastDownloadedAt)}` : 'Not yet'],
            ].map(([k, v]) => (
              <div key={k} className="p-2.5 rounded-md bg-inset">
                <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">{k}</p>
                <p className="font-semibold text-[var(--text-primary)] mt-0.5">{v}</p>
              </div>
            ))}
          </div>

          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] mb-2"><History className="w-4 h-4" /> Issuance history</p>
            {history === null ? (
              <p className="text-xs text-[var(--text-muted)] flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</p>
            ) : (
              <div className="border border-[var(--border-default)] rounded-md overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase">
                      <th className="p-2">Card No.</th><th className="p-2">Version</th><th className="p-2">Issued</th><th className="p-2">Status</th><th className="p-2">Prints</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {history.map(h => (
                      <tr key={h.cardNumber}>
                        <td className="p-2 font-mono">{h.cardNumber}</td>
                        <td className="p-2">{h.version}</td>
                        <td className="p-2">{shortDate(h.issuedAt)} · {h.issuedBy ?? 'Automatically'}</td>
                        <td className="p-2">
                          {h.status === 'active'
                            ? <span className="text-success font-bold">Active</span>
                            : <span className="text-[var(--text-secondary)]">Replaced {shortDate(h.replacedAt)}{h.replaceReason ? ` — ${h.replaceReason}` : ''}</span>}
                        </td>
                        <td className="p-2">{h.printCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── The panel ──────────────────────────────────────────────────────────────────

type Filter = 'all' | 'unprinted' | 'outdated' | 'nophoto';

/**
 * Student ID cards inside the admin Students section. Cards are issued by the server when a
 * student is registered; here the admin previews, prints and downloads them (one or many),
 * adds photos, and regenerates a card when needed. `refreshKey` reloads the list (e.g. after a
 * student was added or edited in the directory above).
 */
export function StudentIdCardsPanel({ refreshKey }: { refreshKey?: unknown }) {
  const [rows, setRows] = useState<IdCardRow[]>([]);
  const [summary, setSummary] = useState<IdCardSummary | null>(null);
  const [state, setState] = useState<{ loading: boolean; error?: string }>({ loading: true });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [program, setProgram] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [bulk, setBulk] = useState<{ busy: '' | 'print' | 'download' | 'missing'; message?: string; ok?: boolean }>({ busy: '' });
  const [layout, setLayout] = useState<CardLayout>(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY);
      return saved === 'card' || saved === 'a4-duplex' ? saved : 'a4';
    } catch { return 'a4'; }
  });

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState(s => ({ ...s, loading: true }));
    try {
      const res = await listIdCards();
      setRows(res.data);
      setSummary(res.summary);
      setState({ loading: false });
    } catch (e) {
      setState({ loading: false, error: errorText(e) });
    }
  }, []);

  useEffect(() => { void load(); }, [load, refreshKey]);

  const chooseLayout = (l: CardLayout) => {
    setLayout(l);
    try { localStorage.setItem(LAYOUT_KEY, l); } catch { /* ignore */ }
  };

  const programs = useMemo(() => [...new Set(rows.map(r => r.student.program))].sort(), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(r => {
      if (q && ![r.student.name, r.student.id, r.card?.cardNumber ?? '', r.student.phone ?? ''].some(v => v.toLowerCase().includes(q))) return false;
      if (program && r.student.program !== program) return false;
      if (filter === 'unprinted') return !!r.card && r.card.printCount === 0;
      if (filter === 'outdated') return !!r.card?.outdated;
      if (filter === 'nophoto') return !r.student.hasPhoto;
      return true;
    });
  }, [rows, query, filter, program]);

  const selectable = visible.filter(r => r.card);
  const allSelected = selectable.length > 0 && selectable.every(r => selected.has(r.student.id));
  const toggleAll = () => setSelected(prev => {
    const next = new Set(prev);
    if (allSelected) selectable.forEach(r => next.delete(r.student.id));
    else selectable.slice(0, BULK_LIMIT).forEach(r => next.add(r.student.id));
    return next;
  });
  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const run = async (mode: 'print' | 'download', targets: IdCardRow[]) => {
    const list = targets.filter(r => r.card).slice(0, BULK_LIMIT);
    if (!list.length) return;
    setBulk({ busy: mode });
    try {
      const cards = await withPhotos(list);
      await (mode === 'print' ? printIdCards : downloadIdCards)(cards, layout);
      await logIdCardActivity(cards.map(c => c.card.cardNumber), mode);
      setBulk({ busy: '', ok: true, message: `${mode === 'print' ? 'Sent' : 'Downloaded'} ${cards.length} ID card${cards.length === 1 ? '' : 's'}${mode === 'print' ? ' to the printer' : ''}.` });
      void load(true);
    } catch (e) {
      setBulk({ busy: '', ok: false, message: errorText(e) });
    }
  };

  const generateMissing = async () => {
    setBulk({ busy: 'missing' });
    try {
      const res = await generateMissingIdCards();
      setBulk({ busy: '', ok: true, message: res.message });
      void load(true);
    } catch (e) {
      setBulk({ busy: '', ok: false, message: errorText(e) });
    }
  };

  const selectedRows = rows.filter(r => selected.has(r.student.id) && r.card);
  const openRow = openId ? rows.find(r => r.student.id === openId) ?? null : null;

  const onChanged = useCallback((row?: IdCardRow) => {
    if (row) setRows(prev => prev.map(r => (r.student.id === row.student.id ? row : r)));
    void load(true);
  }, [load]);

  const chip = 'px-3 py-2 rounded-md bg-[var(--bg-panel)] border border-[var(--border-default)]';
  const btn = 'px-3.5 py-2 rounded-md font-bold text-xs flex items-center gap-1.5 disabled:opacity-50';

  return (
    <section className="space-y-4" aria-labelledby="id-cards-title">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2">
        <div>
          <h2 id="id-cards-title" className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
            <IdCardIcon className="w-5 h-5 text-gold-ink" /> Student ID Cards
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">Issued automatically when a student is registered — one active card per student. Preview, print, download or regenerate them here.</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          Print / PDF format
          <select value={layout} onChange={e => chooseLayout(e.target.value as CardLayout)}
            className="px-2.5 py-2 rounded-md bg-inset border border-[var(--border-default)] text-[var(--text-primary)] text-xs">
            <option value="a4">A4 paper, real card size — front &amp; back side by side</option>
            <option value="a4-duplex">A4 double-sided, 8 cards per sheet</option>
            <option value="card">Plastic ID card printer (CR80)</option>
          </select>
        </label>
      </div>

      {summary && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className={chip}><b className="text-[var(--text-primary)]">{summary.issued}</b> <span className="text-[var(--text-secondary)]">of {summary.students} students have a card</span></span>
          <span className={chip}><b className="text-[var(--text-primary)]">{summary.printed}</b> <span className="text-[var(--text-secondary)]">printed</span></span>
          {summary.outdated > 0 && (
            <button onClick={() => setFilter('outdated')} className={`${chip} border-amber-500/50 text-[var(--text-primary)] hover:bg-hover`}>
              <b>{summary.outdated}</b> need regenerating (details changed)
            </button>
          )}
          {summary.missing > 0 && (
            <button onClick={() => void generateMissing()} disabled={bulk.busy === 'missing'} className={`${chip} border-red-500/50 text-danger hover:bg-hover flex items-center gap-1.5`}>
              {bulk.busy === 'missing' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {summary.missing} missing — generate now
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-2 lg:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, student ID, card number or phone"
            className="w-full pl-9 pr-3 py-2 rounded-md bg-inset border border-[var(--border-default)] text-xs text-[var(--text-primary)]" />
        </div>
        <select value={program} onChange={e => setProgram(e.target.value)} aria-label="Program"
          className="px-2.5 py-2 rounded-md bg-inset border border-[var(--border-default)] text-xs text-[var(--text-primary)]">
          <option value="">All programs</option>
          {programs.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filter} onChange={e => setFilter(e.target.value as Filter)} aria-label="Show"
          className="px-2.5 py-2 rounded-md bg-inset border border-[var(--border-default)] text-xs text-[var(--text-primary)]">
          <option value="all">All cards</option>
          <option value="unprinted">Not printed yet</option>
          <option value="outdated">Need regenerating</option>
          <option value="nophoto">No photo</option>
        </select>
        <div className="flex gap-2">
          <button onClick={() => void run('download', selectedRows)} disabled={!selectedRows.length || !!bulk.busy} className={`${btn} bg-gold text-black hover:bg-gold-light`}>
            {bulk.busy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} PDF{selectedRows.length ? ` (${selectedRows.length})` : ''}
          </button>
          <button onClick={() => void run('print', selectedRows)} disabled={!selectedRows.length || !!bulk.busy} className={`${btn} bg-hover text-[var(--text-primary)] hover:bg-hover-strong`}>
            {bulk.busy === 'print' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Print{selectedRows.length ? ` (${selectedRows.length})` : ''}
          </button>
        </div>
      </div>

      {bulk.message && (
        <p className={`text-xs flex items-center gap-1.5 ${bulk.ok ? 'text-success' : 'text-danger'}`}>
          {bulk.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {bulk.message}
        </p>
      )}
      {state.error && (
        <div className="flex items-center gap-3 p-3 rounded-md border border-red-500/40 bg-red-500/10 text-xs text-[var(--text-primary)]">
          <AlertTriangle className="w-4 h-4 text-danger" /> <span className="flex-1">{state.error}</span>
          <button onClick={() => void load()} className="font-bold text-gold-ink hover:underline">Try again</button>
        </div>
      )}

      <div className="bg-[var(--bg-panel)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
              <th className="p-3.5 w-8">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all shown cards" className="accent-[var(--gold,#E9C349)]" />
              </th>
              <th className="p-3.5">Student</th>
              <th className="p-3.5">Card No.</th>
              <th className="p-3.5">Program</th>
              <th className="p-3.5">Year</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Issued</th>
              <th className="p-3.5">Printed</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {state.loading && rows.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-[var(--text-muted)]"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading ID cards…</td></tr>
            )}
            {!state.loading && visible.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-[var(--text-muted)]">No ID cards match.</td></tr>
            )}
            {visible.map(r => (
              <tr key={r.student.id} className={`hover:bg-hover ${selected.has(r.student.id) ? 'bg-gold/10' : ''}`}>
                <td className="p-3.5">
                  <input type="checkbox" disabled={!r.card} checked={selected.has(r.student.id)} onChange={() => toggle(r.student.id)}
                    aria-label={`Select ${r.student.name}`} />
                </td>
                <td className="p-3.5">
                  <button onClick={() => r.card && setOpenId(r.student.id)} className="flex items-center gap-2.5 text-left group" disabled={!r.card}>
                    <span className="w-8 h-8 rounded-md bg-gold/15 text-gold-ink font-bold flex items-center justify-center shrink-0 text-[11px]">
                      {initials(r.student.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-[var(--text-primary)] group-hover:text-gold-ink">{r.student.name}</span>
                      <span className="block font-mono text-[10px] text-[var(--text-muted)]">{r.student.id}{r.student.hasPhoto ? '' : ' · no photo'}</span>
                    </span>
                  </button>
                </td>
                <td className="p-3.5 font-mono">
                  {r.card ? (
                    <>
                      {r.card.cardNumber}
                      {r.card.version > 1 && <span className="ml-1 text-[10px] text-[var(--text-muted)]">v{r.card.version}</span>}
                      {r.card.outdated && <span title="Details changed after issue — regenerate" className="ml-1.5 text-amber-500"><AlertTriangle className="w-3.5 h-3.5 inline" /></span>}
                    </>
                  ) : <span className="text-danger font-sans">Not generated yet</span>}
                </td>
                <td className="p-3.5 text-[var(--text-secondary)]">{r.student.program}</td>
                <td className="p-3.5 font-mono text-[var(--text-secondary)]">{r.card?.academicYear ?? '—'}</td>
                <td className="p-3.5">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold text-white" style={{ background: rgb(statusColor(r.student.status)) }}>{r.student.status}</span>
                </td>
                <td className="p-3.5 text-[var(--text-secondary)] whitespace-nowrap">
                  {r.card ? <>{shortDate(r.card.issuedAt)}<span className="block text-[10px] text-[var(--text-muted)]">{r.card.issuedBy ?? 'Automatic'}</span></> : '—'}
                </td>
                <td className="p-3.5 text-[var(--text-secondary)] whitespace-nowrap">
                  {r.card?.printCount ? <>{r.card.printCount}×<span className="block text-[10px] text-[var(--text-muted)]">{shortDate(r.card.lastPrintedAt)}</span></> : <span className="text-[var(--text-muted)]">Not yet</span>}
                </td>
                <td className="p-3.5 text-right whitespace-nowrap">
                  <div className="inline-flex gap-1">
                    <button onClick={() => setOpenId(r.student.id)} disabled={!r.card} title="Preview and manage" className="p-1.5 rounded-md hover:bg-hover-strong text-gold-ink disabled:opacity-40"><Eye className="w-4 h-4" /></button>
                    <button onClick={() => void run('download', [r])} disabled={!r.card || !!bulk.busy} title="Download PDF" className="p-1.5 rounded-md hover:bg-hover-strong text-[var(--text-primary)] disabled:opacity-40"><Download className="w-4 h-4" /></button>
                    <button onClick={() => void run('print', [r])} disabled={!r.card || !!bulk.busy} title="Print" className="p-1.5 rounded-md hover:bg-hover-strong text-[var(--text-primary)] disabled:opacity-40"><Printer className="w-4 h-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected.size > 0 && (
        <p className="text-[11px] text-[var(--text-muted)]">
          {selectedRows.length} selected{selectedRows.length >= BULK_LIMIT ? ` (up to ${BULK_LIMIT} at a time)` : ''}.{' '}
          <button onClick={() => setSelected(new Set())} className="text-gold-ink hover:underline">Clear selection</button>
        </p>
      )}

      {openRow && <CardDialog row={openRow} layout={layout} onClose={() => setOpenId(null)} onChanged={onChanged} />}
    </section>
  );
}
