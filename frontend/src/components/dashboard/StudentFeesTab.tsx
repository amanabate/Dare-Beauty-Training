import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, CalendarDays, CheckCircle2, Clock, CreditCard, Loader2, Receipt, RefreshCw, Upload, Wallet, X,
} from 'lucide-react';
import { DetailBody, DetailHeader, DetailPanel, DetailSection, DetailText } from './DetailPanel';
import { PaymentMethodPicker } from '../modals/PaymentMethodPicker';
import { findPaymentAccount, usePaymentAccounts } from '../../data/paymentAccounts';
import { AdmissionsApiError, hasServerSession } from '../../data/admissionsApi';
import {
  Installment, MyFees, birr, dateLabel, fetchFeeReceiptUrl, getMyFees, installmentTone, itemLabel, ordinal, submitFeeReceipt,
} from '../../data/feesApi';

const INPUT =
  'w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all placeholder:text-[var(--text-muted)]';
const LABEL = 'block text-[10px] font-bold font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1';
const CARD = 'bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)]';
const MAX_BYTES = 5 * 1024 * 1024;

/** Student → Fees: their monthly and custom payments (dates set by the admin) and a receipt for each one. */
export function StudentFeesTab() {
  const live = hasServerSession();
  const [fees, setFees] = useState<MyFees | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState<Installment | null>(null);
  const [viewing, setViewing] = useState<Installment | null>(null);
  const [notice, setNotice] = useState('');

  /** quiet: a background refresh — no spinner, and a failure keeps what is already shown. */
  const load = useCallback(async (quiet = false) => {
    if (!hasServerSession()) { setLoading(false); return; }
    if (!quiet) { setLoading(true); setError(''); }
    try {
      setFees(await getMyFees());
      if (quiet) setError('');
    } catch (e) {
      if (!quiet) setError(e instanceof AdmissionsApiError ? e.message : 'Could not load your fees.');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // The admin may change the payment plan at any time: pick it up when the student comes back to the app.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load(true); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [load]);

  if (!live) {
    return (
      <div className={`${CARD} p-8 text-center text-xs text-[var(--text-muted)]`}>
        Your fees are on the server. Sign in with your own student account to see and pay them.
      </div>
    );
  }

  const s = fees?.summary;
  const next = fees?.installments.find(i => i.canPay);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Fees</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {fees?.plan?.hasMonthly
              ? `${fees.plan.program}: ${birr(fees.plan.monthlyFee)} a month, due on the ${ordinal(fees.plan.dueDay)}${fees.plan.customFees.length ? ', plus the other payments below' : ''}. Pay each one and upload the receipt.`
              : fees?.plan?.hasPlan
              ? `${fees.plan.program}: pay each payment below and upload the receipt.`
              : 'Your payments and receipts.'}
          </p>
        </div>
        <button onClick={() => void load()} disabled={loading} aria-label="Refresh" className="p-2 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-secondary)] disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {notice && (
        <div role="status" className="flex items-start gap-2 p-3 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-success">
          <CheckCircle2 className="w-4 h-4 shrink-0" />{notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-danger flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />{error}
        </div>
      )}
      {loading && !fees && (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
      )}

      {fees && !fees.installments.length && (
        <div className={`${CARD} p-8 text-center text-xs text-[var(--text-muted)]`}>
          Payments are not set up for your program yet. The office will let you know.
        </div>
      )}

      {fees && s && fees.installments.length > 0 && (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Next payment', value: next ? birr(next.amount) : 'All paid', sub: next ? `${itemLabel(next)} · due ${dateLabel(next.dueDate)}` : '', icon: <CalendarDays className="w-3.5 h-3.5" />, tone: 'text-gold-ink' },
              { label: 'Paid', value: birr(s.paid), sub: `${s.itemsPaid} of ${s.items} payments`, icon: <CheckCircle2 className="w-3.5 h-3.5" />, tone: 'text-success' },
              { label: 'Outstanding', value: birr(s.outstanding), sub: s.pending ? `${birr(s.pending)} being checked` : '', icon: <Wallet className="w-3.5 h-3.5" />, tone: 'text-warning' },
              { label: 'Overdue', value: String(s.overdueCount), sub: s.overdueCount ? 'Please pay soon' : 'Nothing overdue', icon: <AlertTriangle className="w-3.5 h-3.5" />, tone: s.overdueCount ? 'text-danger' : 'text-[var(--text-primary)]' },
            ].map(t => (
              <div key={t.label} className={`${CARD} p-4`}>
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[var(--text-muted)]">{t.icon}{t.label}</div>
                <div className={`text-lg font-mono font-bold mt-1 ${t.tone}`}>{t.value}</div>
                {t.sub && <div className="text-[11px] text-[var(--text-muted)]">{t.sub}</div>}
              </div>
            ))}
          </div>

          {/* Payments, by due date */}
          <div className={`${CARD} divide-y divide-[var(--border-subtle)] overflow-hidden`}>
            {fees.installments.map(i => (
              <div key={i.key} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <button type="button" onClick={() => i.paymentId && setViewing(i)} disabled={!i.paymentId} className="flex items-center gap-3 min-w-0 text-left disabled:cursor-default">
                  <span className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 font-bold text-sm ${
                    i.status === 'Confirmed' ? 'bg-emerald-500/15 text-success' : i.status === 'Overdue' || i.status === 'Rejected' ? 'bg-red-500/15 text-danger' : 'bg-gold/15 text-gold-ink'
                  }`}>
                    {i.status === 'Confirmed' ? <CheckCircle2 className="w-5 h-5" /> : i.status === 'Pending Verification' ? <Clock className="w-5 h-5" /> : i.number ?? <Receipt className="w-5 h-5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[var(--text-primary)]">{itemLabel(i)}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">Due {dateLabel(i.dueDate)} · <span className="font-mono">{birr(i.amount)}</span></span>
                    {i.status === 'Rejected' && i.rejectionReason && <span className="block text-[11px] text-danger mt-0.5">Not accepted: {i.rejectionReason}</span>}
                  </span>
                </button>
                <div className="flex items-center gap-2 sm:justify-end">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${installmentTone[i.status]}`}>
                    {i.status === 'Pending Verification' ? 'Being checked' : i.status}
                  </span>
                  {i.canPay && (
                    <button
                      onClick={() => setPaying(i)}
                      className={`px-3.5 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all ${
                        i.status === 'Upcoming' ? 'bg-hover hover:bg-hover-strong text-[var(--text-primary)]' : 'bg-gold text-black hover:brightness-110 shadow-md shadow-gold/20'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {i.status === 'Rejected' ? 'Send again' : 'Pay'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <PayPanel
        installment={paying}
        program={fees?.plan?.program}
        onClose={() => setPaying(null)}
        onSubmitted={i => {
          setPaying(null);
          setNotice(`Receipt for ${itemLabel(i)} sent. The office will check it and confirm.`);
          window.setTimeout(() => setNotice(''), 7000);
          void load();
        }}
      />
      <ViewPanel installment={viewing} fees={fees} onClose={() => setViewing(null)} />
    </div>
  );
}

function PayPanel({
  installment, program, onClose, onSubmitted,
}: {
  installment: Installment | null;
  program?: string;
  onClose: () => void;
  onSubmitted: (i: Installment) => void;
}) {
  const accounts = usePaymentAccounts();
  const [method, setMethod] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setMethod(''); setReference(''); setNote(''); setFile(null); setPreview(null); setError('');
  }, [installment?.key]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_BYTES) { setError('The receipt must be 5 MB or smaller.'); return; }
    setError('');
    setFile(f);
    if (f.type.startsWith('image/')) {
      const r = new FileReader();
      r.onloadend = () => setPreview(r.result as string);
      r.readAsDataURL(f);
    } else {
      setPreview(null);
    }
  };

  const send = async () => {
    if (!installment) return;
    if (!file) { setError('Upload a screenshot or photo of your receipt.'); return; }
    setSending(true);
    setError('');
    try {
      await submitFeeReceipt({
        month: installment.month,
        feeId: installment.feeId,
        receipt: file,
        paymentMethod: findPaymentAccount(accounts, method)?.name ?? undefined,
        reference: reference.trim() || undefined,
        note: note.trim() || undefined,
      });
      onSubmitted(installment);
    } catch (e) {
      setError(e instanceof AdmissionsApiError ? e.message : 'Could not send the receipt. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <DetailPanel
      open={!!installment}
      onClose={onClose}
      label={installment ? `Pay ${itemLabel(installment)}` : 'Pay'}
      footer={installment && (
        <>
          <button onClick={() => void send()} disabled={sending} className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 flex items-center justify-center gap-1.5 disabled:opacity-60">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {sending ? 'Sending…' : 'Send receipt'}
          </button>
          <button onClick={onClose} className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs">Cancel</button>
        </>
      )}
    >
      {installment && (
        <>
          <DetailHeader icon={<CreditCard />} eyebrow={installment.number ? `Month ${installment.number}` : 'Payment'} title={`Pay ${itemLabel(installment)}`} onClose={onClose}
            badge={program ? <p className="text-xs text-[var(--text-secondary)]">{program}</p> : undefined} />
          <DetailBody>
            <div className="p-4 rounded-md bg-inset flex items-end justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Amount to pay</div>
                <div className="text-2xl font-mono font-bold text-[var(--text-primary)] mt-1">{birr(installment.amount)}</div>
              </div>
              <div className="text-right text-xs">
                <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Due date</div>
                <div className={`font-semibold mt-1 ${installment.status === 'Overdue' ? 'text-danger' : 'text-[var(--text-primary)]'}`}>{dateLabel(installment.dueDate)}</div>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-danger flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />{error}
              </div>
            )}

            <PaymentMethodPicker accounts={accounts} value={method} onChange={setMethod} label="Where did you pay?" />

            <div>
              <span className={LABEL}>Payment receipt *</span>
              <input id="fee-receipt" type="file" accept="image/*,application/pdf" className="sr-only" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
              {file ? (
                <div className="flex items-center gap-3 p-3 rounded-md border border-gold/50 bg-gold/10">
                  {preview ? <img src={preview} alt="Receipt" className="w-14 h-14 rounded-lg object-cover shrink-0" /> : <CreditCard className="w-8 h-8 text-gold-ink shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-success" />Receipt ready</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">{file.name}</div>
                  </div>
                  <button type="button" onClick={() => { setFile(null); setPreview(null); }} aria-label="Remove receipt" className="p-2 rounded-lg text-danger hover:bg-red-500/10"><X className="w-4 h-4" /></button>
                </div>
              ) : (
                <label htmlFor="fee-receipt" className="flex items-center gap-4 p-4 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)] hover:border-gold/60 cursor-pointer transition-colors">
                  <span className="w-11 h-11 rounded-md bg-gold/15 text-gold-ink flex items-center justify-center shrink-0"><Upload className="w-5 h-5" /></span>
                  <span>
                    <span className="block text-sm font-semibold text-[var(--text-primary)]">Upload receipt screenshot</span>
                    <span className="block text-xs text-[var(--text-muted)]">Telebirr, CBE Birr or bank transfer · photo or PDF · max 5 MB</span>
                  </span>
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL} htmlFor="fee-ref">Transaction number</label>
                <input id="fee-ref" className={INPUT} value={reference} onChange={e => setReference(e.target.value)} maxLength={120} placeholder="Optional" />
              </div>
              <div>
                <label className={LABEL} htmlFor="fee-note">Note</label>
                <input id="fee-note" className={INPUT} value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="Optional" />
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">The amount, what it is for and today's date are filled in for you.</p>
          </DetailBody>
        </>
      )}
    </DetailPanel>
  );
}

function ViewPanel({ installment, fees, onClose }: { installment: Installment | null; fees: MyFees | null; onClose: () => void }) {
  const payment = fees?.payments.find(p => p.id === installment?.paymentId) ?? null;
  const [receipt, setReceipt] = useState<{ url?: string; isPdf?: boolean; error?: string } | null>(null);

  useEffect(() => {
    setReceipt(null);
    if (!payment?.hasReceipt) return;
    let url: string | undefined;
    let cancelled = false;
    fetchFeeReceiptUrl(payment.id, 'student')
      .then(r => { url = r.url; if (!cancelled) setReceipt(r); })
      .catch(() => { if (!cancelled) setReceipt({ error: 'Could not load the receipt.' }); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [payment?.id, payment?.hasReceipt]);

  return (
    <DetailPanel open={!!installment && !!payment} onClose={onClose} label={installment ? `Payment for ${itemLabel(installment)}` : 'Payment'}>
      {installment && payment && (
        <>
          <DetailHeader icon={<CreditCard />} eyebrow={payment.id} title={itemLabel(installment)} onClose={onClose}
            badge={<span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${installmentTone[payment.status]}`}>{payment.status === 'Pending Verification' ? 'Being checked' : payment.status}</span>} />
          <DetailBody>
            <div className="p-4 rounded-md bg-inset">
              <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Amount</div>
              <div className="text-2xl font-mono font-bold text-[var(--text-primary)] mt-1">{birr(payment.amount)}</div>
            </div>
            <DetailSection title="Payment" rows={[
              ['Due date', dateLabel(payment.dueDate)],
              ['Sent', payment.submittedAt ? new Date(payment.submittedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : null],
              ['Paid via', payment.paymentMethod],
              ['Transaction', payment.reference],
            ]} />
            {payment.rejectionReason && <DetailSection title="Why it was not accepted"><DetailText>{payment.rejectionReason}</DetailText></DetailSection>}
            {payment.hasReceipt && (
              <DetailSection title="Your receipt">
                {!receipt ? <div className="h-32 rounded-md bg-inset flex items-center justify-center"><Loader2 className="w-4 h-4 animate-spin text-[var(--text-muted)]" /></div>
                  : receipt.error ? <p className="text-xs text-warning">{receipt.error}</p>
                  : receipt.isPdf ? <a href={receipt.url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-gold-ink underline">Open the PDF receipt</a>
                  : <img src={receipt.url} alt="Your receipt" className="w-full max-h-[50vh] object-contain rounded-md border border-[var(--border-default)] bg-inset" />}
              </DetailSection>
            )}
          </DetailBody>
        </>
      )}
    </DetailPanel>
  );
}

export default StudentFeesTab;
