import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CalendarDays, CheckCircle, Clock, CreditCard, Edit, Loader2, Plus, Receipt, RefreshCw, RotateCcw,
  Trash2, Users, Wallet, X, XCircle,
} from 'lucide-react';
import { DetailBody, DetailHeader, DetailPanel, DetailSection, DetailText, rowProps, rowTitleClass } from './DetailPanel';
import SavePdfButton from '../shared/SavePdfButton';
import { AdmissionsApiError, hasServerSession } from '../../data/admissionsApi';
import { useAdminPrograms } from '../../data/programsStore';
import {
  CustomFee, FeePayment, FeePaymentStatus, FeePlan, StudentFeeRow, birr, customDueLabel, dateLabel, fetchFeeReceiptUrl,
  installmentTone, itemLabel, listFeePayments, listFeePlans, listFeeStudents, ordinal, previewDueDates, reviewFeePayment,
  saveFeePlan,
} from '../../data/feesApi';

const INPUT =
  'w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all placeholder:text-[var(--text-muted)]';
const LABEL = 'block text-[10px] font-bold font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1';
const CARD = 'bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)]';

const PAY_TABS: { key: FeePaymentStatus; label: string; icon: React.ReactNode }[] = [
  { key: 'Pending Verification', label: 'Pending', icon: <Clock className="w-3.5 h-3.5" /> },
  { key: 'Confirmed', label: 'Confirmed', icon: <CheckCircle className="w-3.5 h-3.5" /> },
  { key: 'Rejected', label: 'Rejected', icon: <XCircle className="w-3.5 h-3.5" /> },
];

const errorText = (e: unknown, fallback: string) => (e instanceof AdmissionsApiError ? e.message : fallback);

/** Admin → Fees: each program's monthly and custom payments, receipts to check, and every student's payments. */
export function FeesPanel() {
  const live = hasServerSession();
  const [plans, setPlans] = useState<FeePlan[]>([]);
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [students, setStudents] = useState<StudentFeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [programFilter, setProgramFilter] = useState<string>('all');
  const [payTab, setPayTab] = useState<FeePaymentStatus>('Pending Verification');
  const [editingPlan, setEditingPlan] = useState<FeePlan | null>(null);
  const [openPaymentId, setOpenPaymentId] = useState<string | null>(null);
  const [openStudentId, setOpenStudentId] = useState<string | null>(null);

  const flash = (tone: 'ok' | 'error', text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(n => (n?.text === text ? null : n)), 6000);
  };

  const load = useCallback(async () => {
    if (!hasServerSession()) { setLoading(false); return; }
    setLoading(true);
    setLoadError('');
    try {
      const [p, pay, st] = await Promise.all([listFeePlans(), listFeePayments(), listFeeStudents()]);
      setPlans(p);
      setPayments(pay);
      setStudents(st);
    } catch (e) {
      setLoadError(errorText(e, 'Could not load fees.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // A program added, renamed or removed (Programs page, or another tab) gets its plan card here.
  const programsKey = useAdminPrograms().map(p => `${p.id}:${p.name}`).join('|');
  const seenProgramsKey = React.useRef(programsKey);
  useEffect(() => {
    if (seenProgramsKey.current === programsKey) return;
    seenProgramsKey.current = programsKey;
    void load();
  }, [programsKey, load]);

  // ── Program filter ──
  const inProgram = <T extends { programId: string | null }>(rows: T[]) =>
    programFilter === 'all' ? rows : rows.filter(r => r.programId === programFilter);
  const shownPlans = programFilter === 'all' ? plans : plans.filter(p => p.programId === programFilter);
  const shownPayments = inProgram(payments);
  const shownStudents = inProgram(students).filter(s => s.hasPlan || programFilter !== 'all');
  const tabPayments = shownPayments.filter(p => p.status === payTab);

  const totals = useMemo(() => ({
    pending: shownPayments.filter(p => p.status === 'Pending Verification').length,
    collected: shownStudents.reduce((n, s) => n + s.paid, 0),
    outstanding: shownStudents.reduce((n, s) => n + s.outstanding, 0),
    overdueStudents: shownStudents.filter(s => s.overdueCount > 0).length,
  }), [shownPayments, shownStudents]);

  const openPayment = payments.find(p => p.id === openPaymentId) ?? null;
  const openStudent = students.find(s => s.studentId === openStudentId) ?? null;
  const filterName = programFilter === 'all' ? 'All programs' : plans.find(p => p.programId === programFilter)?.program ?? programFilter;

  if (!live) {
    return (
      <div className="p-8 rounded-lg border border-dashed border-[var(--border-default)] text-center text-xs text-[var(--text-muted)]">
        Fees are saved on the server. Sign out and sign in with your admin account to manage them.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Fees</h2>
          <p className="text-xs text-[var(--text-secondary)]">Set each program's monthly payment and any other payments it needs (registration, kit, exam…). Due dates are worked out for every student automatically; they submit a receipt for each one.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <SavePdfButton
            compact
            build={() => ({
              filename: `Fees_${filterName.replace(/\W+/g, '_')}`,
              title: 'Fees',
              subtitle: filterName,
              headers: ['Student ID', 'Student', 'Program', 'Payments made', 'Overdue', 'Next due', 'Paid', 'Outstanding'],
              rows: shownStudents.map(s => [s.studentId, s.name, s.program, `${s.itemsPaid}/${s.items}`, s.overdueCount, dateLabel(s.nextDueDate), birr(s.paid), birr(s.outstanding)]),
            })}
          />
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-gold text-black text-xs font-bold hover:brightness-110 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {notice && (
        <div role="status" className={`flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold border ${
          notice.tone === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-success' : 'bg-red-500/10 border-red-500/30 text-danger'
        }`}>
          {notice.tone === 'ok' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {notice.text}
        </div>
      )}
      {loadError && (
        <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-danger flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />{loadError}
        </div>
      )}

      {/* Program filter */}
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filter by program">
        {[{ programId: 'all', program: 'All programs', hasPlan: true } as Pick<FeePlan, 'programId' | 'program' | 'hasPlan'>, ...plans].map(p => {
          const active = programFilter === p.programId;
          return (
            <button
              key={p.programId}
              role="tab"
              aria-selected={active}
              onClick={() => setProgramFilter(p.programId)}
              className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border whitespace-nowrap transition-all ${
                active ? 'bg-gold text-black border-gold shadow-md shadow-gold/20' : 'bg-[var(--bg-panel)] border-[var(--border-default)] text-[var(--text-secondary)] hover:border-gold/50 hover:text-[var(--text-primary)]'
              }`}
            >
              {p.programId !== 'all' && <span className={`w-1.5 h-1.5 rounded-full ${p.hasPlan ? 'bg-emerald-500' : 'bg-[var(--border-strong)]'}`} title={p.hasPlan ? 'Plan set up' : 'No plan yet'} />}
              {p.program}
            </button>
          );
        })}
      </div>

      {/* Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Receipts to check', value: String(totals.pending), icon: <Clock />, tone: 'text-warning' },
          { label: 'Collected', value: birr(totals.collected), icon: <Wallet />, tone: 'text-success' },
          { label: 'Outstanding', value: birr(totals.outstanding), icon: <CreditCard />, tone: 'text-gold-ink' },
          { label: 'Students overdue', value: String(totals.overdueStudents), icon: <AlertTriangle />, tone: 'text-danger' },
        ].map(t => (
          <div key={t.label} className={`${CARD} p-4`}>
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[var(--text-muted)] [&>svg]:w-3.5 [&>svg]:h-3.5">{t.icon}{t.label}</div>
            <div className={`text-lg font-mono font-bold mt-1 ${t.tone}`}>{t.value}</div>
          </div>
        ))}
      </div>

      {/* Plans */}
      <section className="space-y-3">
        <h3 className="text-base font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-gold-ink" /> Payment plans
        </h3>
        {loading && !plans.length ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {shownPlans.map(p => (
              <div key={p.programId} className={`${CARD} p-5 flex flex-col gap-3 ${p.hasPlan ? '' : 'border-dashed'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[var(--text-primary)] truncate">{p.program}</div>
                    <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1 mt-0.5"><Users className="w-3 h-3" />{p.students ?? 0} students</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${p.hasPlan ? 'bg-emerald-500/20 text-success' : 'bg-hover text-[var(--text-muted)]'}`}>
                    {p.hasPlan ? 'Active' : 'Not set up'}
                  </span>
                </div>
                {p.hasMonthly && (
                  <div className="p-3 rounded-md bg-inset">
                    <div className="text-xl font-mono font-bold text-[var(--text-primary)]">{birr(p.monthlyFee)}<span className="text-xs text-[var(--text-muted)] font-sans font-normal"> / month</span></div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-1">Due on the {ordinal(p.dueDay)} of every month · {p.months} months by default</div>
                  </div>
                )}
                {p.customFees.length > 0 && (
                  <ul className="rounded-md border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                    {p.customFees.map(f => (
                      <li key={f.id ?? f.name} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0">
                          <span className="block font-semibold text-[var(--text-primary)] truncate">{f.name}</span>
                          <span className="block text-[11px] text-[var(--text-muted)]">{customDueLabel(f)}</span>
                        </span>
                        <span className="font-mono font-bold text-[var(--text-primary)] whitespace-nowrap">{birr(f.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {!p.hasPlan && (
                  <p className="text-xs text-[var(--text-muted)]">No payments yet. Students of this program have nothing to pay.</p>
                )}
                <button
                  onClick={() => setEditingPlan(p)}
                  className={`mt-auto w-full py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    p.hasPlan ? 'bg-hover hover:bg-hover-strong text-[var(--text-primary)]' : 'bg-gold text-black hover:brightness-110'
                  }`}
                >
                  {p.hasPlan ? <><Edit className="w-3.5 h-3.5" /> Edit payments</> : <><Plus className="w-3.5 h-3.5" /> Set up payments</>}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Payments */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-gold-ink" /> Submitted payments
          </h3>
          <div role="tablist" aria-label="Payment status" className="flex gap-1 p-1 rounded-md bg-[var(--bg-panel)] border border-[var(--border-default)] w-full sm:w-fit">
            {PAY_TABS.map(t => {
              const active = payTab === t.key;
              const n = shownPayments.filter(p => p.status === t.key).length;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPayTab(t.key)}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition-all ${
                    active ? 'bg-gold text-black' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-hover'
                  }`}
                >
                  {t.icon}{t.label}
                  <span className={`px-1.5 rounded-full text-[10px] font-mono ${active ? 'bg-black/15' : 'bg-hover'}`}>{n}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                <th className="p-3.5">Payment</th>
                <th className="p-3.5">Student</th>
                <th className="p-3.5 hidden md:table-cell">Program</th>
                <th className="p-3.5">For</th>
                <th className="p-3.5">Amount</th>
                <th className="p-3.5 hidden lg:table-cell">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {tabPayments.map(p => {
                const late = p.submittedAt && p.submittedAt.slice(0, 10) > p.dueDate;
                return (
                  <tr key={p.id} {...rowProps(() => setOpenPaymentId(p.id), { selected: openPaymentId === p.id, label: `${p.studentName}, ${itemLabel(p)}` })}>
                    <td className="p-3.5 font-mono font-bold text-gold-ink whitespace-nowrap">{p.id}</td>
                    <td className="p-3.5">
                      <span className={`font-semibold text-[var(--text-primary)] ${rowTitleClass}`}>{p.studentName}</span>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">{p.studentId}</div>
                    </td>
                    <td className="p-3.5 text-[var(--text-secondary)] hidden md:table-cell">{p.program}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="text-[var(--text-primary)]">{itemLabel(p)}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Due {dateLabel(p.dueDate)}</div>
                    </td>
                    <td className="p-3.5 font-mono font-bold text-[var(--text-primary)] whitespace-nowrap">{birr(p.amount)}</td>
                    <td className="p-3.5 hidden lg:table-cell whitespace-nowrap">
                      <span className="font-mono text-[var(--text-secondary)]">{dateLabel(p.submittedAt?.slice(0, 10))}</span>
                      {late && <span className="ml-1.5 px-1.5 py-px rounded-full bg-red-500/15 text-danger text-[10px] font-bold">Late</span>}
                    </td>
                  </tr>
                );
              })}
              {!tabPayments.length && (
                <tr><td colSpan={6} className="p-8 text-center text-[var(--text-muted)]">
                  {payTab === 'Pending Verification' ? 'No receipts waiting to be checked.' : payTab === 'Confirmed' ? 'No confirmed payments yet.' : 'No rejected payments.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Students */}
      <section className="space-y-3">
        <h3 className="text-base font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
          <Users className="w-4 h-4 text-gold-ink" /> Students' payments
        </h3>
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                <th className="p-3.5">Student</th>
                <th className="p-3.5 hidden md:table-cell">Program</th>
                <th className="p-3.5">Payments made</th>
                <th className="p-3.5 hidden sm:table-cell">Next due</th>
                <th className="p-3.5">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {shownStudents.map(s => (
                <tr key={s.studentId} {...rowProps(() => setOpenStudentId(s.studentId), { selected: openStudentId === s.studentId, label: `${s.name}, payments` })}>
                  <td className="p-3.5">
                    <span className={`font-semibold text-[var(--text-primary)] ${rowTitleClass}`}>{s.name}</span>
                    <div className="text-[11px] text-[var(--text-muted)] font-mono">{s.studentId}</div>
                  </td>
                  <td className="p-3.5 text-[var(--text-secondary)] hidden md:table-cell">{s.program}</td>
                  <td className="p-3.5 min-w-[8rem]">
                    {s.hasPlan ? (
                      <>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-mono text-[var(--text-primary)]">{s.itemsPaid}/{s.items}</span>
                          {s.overdueCount > 0 && <span className="text-danger font-bold">{s.overdueCount} overdue</span>}
                        </div>
                        <div className="h-1.5 rounded-full bg-hover overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${s.items ? (s.itemsPaid / s.items) * 100 : 0}%` }} />
                        </div>
                      </>
                    ) : <span className="text-[var(--text-muted)]">No plan</span>}
                  </td>
                  <td className="p-3.5 hidden sm:table-cell whitespace-nowrap">
                    <div className="font-mono text-[var(--text-secondary)]">{dateLabel(s.nextDueDate)}</div>
                    {s.nextAmount != null && <div className="text-[11px] text-[var(--text-muted)]">{birr(s.nextAmount)}{s.nextName ? ` · ${s.nextName}` : ''}</div>}
                  </td>
                  <td className={`p-3.5 font-mono font-bold whitespace-nowrap ${s.outstanding === 0 && s.hasPlan ? 'text-success' : 'text-warning'}`}>
                    {s.hasPlan ? (s.outstanding === 0 ? 'Paid' : birr(s.outstanding)) : '—'}
                  </td>
                </tr>
              ))}
              {!shownStudents.length && (
                <tr><td colSpan={5} className="p-8 text-center text-[var(--text-muted)]">
                  {programFilter === 'all' ? 'Set up payments for a program to see its students here.' : 'No students in this program.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Side panels */}
      <PlanPanel
        plan={editingPlan}
        onClose={() => setEditingPlan(null)}
        onSaved={saved => {
          setEditingPlan(null);
          flash('ok', saved.hasPlan ? `Payments for ${saved.program} saved. Due dates were updated for its students.` : `Payments for ${saved.program} removed.`);
          void load();
        }}
      />
      <PaymentPanel
        payment={openPayment}
        onClose={() => setOpenPaymentId(null)}
        onReviewed={(updated, text) => {
          setPayments(prev => prev.map(p => (p.id === updated.id ? updated : p)));
          flash('ok', text);
          void listFeeStudents().then(setStudents).catch(() => {});
        }}
        onError={text => flash('error', text)}
      />
      <StudentSchedulePanel student={openStudent} onClose={() => setOpenStudentId(null)} />
    </div>
  );
}

// ── Plan setup ───────────────────────────────────────────────────────────────────

/** A custom payment being edited; amount/days are text while typing. */
interface DraftFee {
  uid: string;
  id?: number;
  name: string;
  amount: string;
  when: 'registration' | 'days' | 'date';
  days: string;
  date: string;
}

const FEE_SUGGESTIONS = ['Registration fee', 'Kit & materials', 'Uniform', 'Exam fee', 'Certificate fee'];

let draftSeq = 0;
const newDraft = (name = ''): DraftFee => ({ uid: `new-${++draftSeq}`, name, amount: '', when: 'registration', days: '30', date: '' });
const toDraft = (f: CustomFee): DraftFee => ({
  uid: `fee-${f.id}`,
  id: f.id,
  name: f.name,
  amount: String(f.amount),
  when: f.dueType === 'date' ? 'date' : f.dueDays ? 'days' : 'registration',
  days: String(f.dueDays || 30),
  date: f.dueDate ?? '',
});

function PlanPanel({ plan, onClose, onSaved }: { plan: FeePlan | null; onClose: () => void; onSaved: (p: FeePlan) => void }) {
  const [monthlyOn, setMonthlyOn] = useState(true);
  const [fee, setFee] = useState('');
  const [months, setMonths] = useState(3);
  const [dueDay, setDueDay] = useState(5);
  const [custom, setCustom] = useState<DraftFee[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!plan) return;
    // A program with only custom payments opens with the monthly payment switched off.
    setMonthlyOn(plan.hasMonthly || !plan.hasPlan);
    setFee(plan.monthlyFee == null ? '' : String(plan.monthlyFee));
    setMonths(plan.months || 3);
    setDueDay(plan.dueDay || 5);
    setCustom(plan.customFees.map(toDraft));
    setError('');
  }, [plan]);

  const patch = (uid: string, change: Partial<DraftFee>) => setCustom(list => list.map(f => (f.uid === uid ? { ...f, ...change } : f)));

  const save = async (removeAll = false) => {
    if (!plan) return;
    const amount = Number(fee);
    if (!removeAll && monthlyOn && (!fee.trim() || !Number.isInteger(amount) || amount < 1)) {
      setError('Enter the monthly amount in ETB (whole birr), or switch the monthly payment off.');
      return;
    }
    const customFees: CustomFee[] = [];
    if (!removeAll) {
      const seen = new Set<string>();
      for (const [n, f] of custom.entries()) {
        const label = f.name.trim() || `Custom payment ${n + 1}`;
        const value = Number(f.amount);
        const days = Number(f.days);
        if (!f.name.trim()) { setError(`Give custom payment ${n + 1} a name (for example "Registration fee").`); return; }
        if (seen.has(f.name.trim().toLowerCase())) { setError(`There are two payments named "${f.name.trim()}". Give each its own name.`); return; }
        seen.add(f.name.trim().toLowerCase());
        if (!f.amount.trim() || !Number.isInteger(value) || value < 1) { setError(`Enter the amount for "${label}" in ETB (whole birr).`); return; }
        if (f.when === 'days' && (!f.days.trim() || !Number.isInteger(days) || days < 1 || days > 730)) { setError(`Enter how many days after registration "${label}" is due (1–730).`); return; }
        if (f.when === 'date' && !f.date) { setError(`Choose the date "${label}" is due.`); return; }
        customFees.push({
          id: f.id,
          name: f.name.trim(),
          amount: value,
          dueType: f.when === 'date' ? 'date' : 'days',
          dueDays: f.when === 'days' ? days : f.when === 'registration' ? 0 : null,
          dueDate: f.when === 'date' ? f.date : null,
        });
      }
      if (!monthlyOn && !customFees.length) { setError('Switch on the monthly payment or add at least one custom payment.'); return; }
    }
    setSaving(true);
    setError('');
    try {
      onSaved(await saveFeePlan(plan.programId, { monthlyFee: removeAll || !monthlyOn ? null : amount, months, dueDay, customFees }));
    } catch (e) {
      setError(errorText(e, 'Could not save the payments.'));
    } finally {
      setSaving(false);
    }
  };

  const preview = previewDueDates(dueDay, months);
  const amount = Number(fee) || 0;
  const monthlyTotal = monthlyOn ? amount * months : 0;
  const customTotal = custom.reduce((n, f) => n + (Number(f.amount) || 0), 0);
  const unusedSuggestions = FEE_SUGGESTIONS.filter(s => !custom.some(f => f.name.trim().toLowerCase() === s.toLowerCase()));

  return (
    <DetailPanel
      open={!!plan}
      onClose={onClose}
      label={plan ? `Payments for ${plan.program}` : 'Payments'}
      footer={plan && (
        <>
          <button onClick={() => void save()} disabled={saving} className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 transition-all flex items-center justify-center gap-1.5 disabled:opacity-60">
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
            {plan.hasPlan ? 'Save changes' : 'Save payments'}
          </button>
          {plan.hasPlan && (
            <button onClick={() => { if (window.confirm(`Remove all payments for ${plan.program}? Its students will have nothing to pay.`)) void save(true); }}
              disabled={saving} className="py-2.5 px-4 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger font-semibold text-xs transition-all flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Remove all
            </button>
          )}
          <button onClick={onClose} className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all">Cancel</button>
        </>
      )}
    >
      {plan && (
        <>
          <DetailHeader icon={<CalendarDays />} eyebrow={plan.programId} title={plan.hasPlan ? 'Edit payments' : 'Set up payments'} onClose={onClose}
            badge={<p className="text-xs text-[var(--text-secondary)]">{plan.program}</p>} />
          <DetailBody>
            {error && (
              <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-danger flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />{error}
              </div>
            )}

            {/* Monthly */}
            <section className="rounded-md border border-[var(--border-default)]">
              <label className="flex items-center justify-between gap-3 p-3 cursor-pointer">
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]"><CalendarDays className="w-4 h-4 text-gold-ink" /> Monthly payment</span>
                  <span className="block text-[11px] text-[var(--text-muted)]">Tuition paid every month. Switch off if this program has none.</span>
                </span>
                <input type="checkbox" className="sr-only peer" checked={monthlyOn} onChange={e => setMonthlyOn(e.target.checked)} />
                <span aria-hidden className="relative w-9 h-5 shrink-0 rounded-full bg-[var(--border-strong)] peer-checked:bg-gold transition-colors after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-gold/50" />
              </label>
              {monthlyOn && (
                <div className="p-3 pt-0 space-y-3">
                  <div>
                    <label className={LABEL} htmlFor="plan-fee">Monthly amount (ETB) *</label>
                    <input id="plan-fee" className={INPUT} type="number" min={1} step={50} inputMode="numeric" value={fee} onChange={e => setFee(e.target.value)} placeholder="e.g. 2500" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={LABEL} htmlFor="plan-day">Due every month on *</label>
                      <select id="plan-day" className={INPUT} value={dueDay} onChange={e => setDueDay(Number(e.target.value))}>
                        {Array.from({ length: 28 }, (_, i) => i + 1).map(d => <option key={d} value={d}>the {ordinal(d)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="plan-months">Number of months *</label>
                      <select id="plan-months" className={INPUT} value={months} onChange={e => setMonths(Number(e.target.value))}>
                        {Array.from({ length: 24 }, (_, i) => i + 1).map(m => <option key={m} value={m}>{m} {m === 1 ? 'month' : 'months'}</option>)}
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    Every student of this program pays for the number of months above. Saving updates their payments and balance at once
                    (a month a student has already paid or submitted keeps its amount).
                    Days stop at 28 so the date exists in every month.
                  </p>
                  <div className="p-3 rounded-md bg-inset text-xs space-y-2">
                    <p className="text-[var(--text-secondary)]">A student registering today pays monthly on:</p>
                    <ol className="space-y-1.5">
                      {preview.map((d, i) => (
                        <li key={d} className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-gold/15 text-gold-ink text-[10px] font-bold flex items-center justify-center">{i + 1}</span>{d}</span>
                          <span className="font-mono font-semibold text-[var(--text-primary)]">{amount ? birr(amount) : '—'}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </section>

            {/* Custom */}
            <section className="rounded-md border border-[var(--border-default)]">
              <div className="p-3">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]"><Receipt className="w-4 h-4 text-gold-ink" /> Custom payments</span>
                <span className="block text-[11px] text-[var(--text-muted)]">Other required payments, paid once. Name each one and choose when it is due.</span>
              </div>
              <div className="p-3 pt-0 space-y-3">
                {custom.map((f, n) => (
                  <div key={f.uid} className="p-3 rounded-md bg-inset space-y-2.5">
                    <div className="flex items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <label className={LABEL} htmlFor={`cf-name-${f.uid}`}>Payment name *</label>
                        <input id={`cf-name-${f.uid}`} className={INPUT} value={f.name} maxLength={80} onChange={e => patch(f.uid, { name: e.target.value })} placeholder="e.g. Registration fee" autoFocus={!f.id && !f.name} />
                      </div>
                      <button type="button" onClick={() => setCustom(list => list.filter(x => x.uid !== f.uid))} aria-label={`Remove ${f.name || `custom payment ${n + 1}`}`}
                        className="p-2.5 rounded-md text-danger hover:bg-red-500/10 transition-colors"><X className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={LABEL} htmlFor={`cf-amount-${f.uid}`}>Amount (ETB) *</label>
                        <input id={`cf-amount-${f.uid}`} className={INPUT} type="number" min={1} step={50} inputMode="numeric" value={f.amount} onChange={e => patch(f.uid, { amount: e.target.value })} placeholder="e.g. 500" />
                      </div>
                      <div>
                        <label className={LABEL} htmlFor={`cf-when-${f.uid}`}>Due *</label>
                        <select id={`cf-when-${f.uid}`} className={INPUT} value={f.when} onChange={e => patch(f.uid, { when: e.target.value as DraftFee['when'] })}>
                          <option value="registration">At registration</option>
                          <option value="days">Days after registration</option>
                          <option value="date">On a set date</option>
                        </select>
                      </div>
                    </div>
                    {f.when === 'days' && (
                      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <input aria-label="Days after registration" className={`${INPUT} w-24`} type="number" min={1} max={730} inputMode="numeric" value={f.days} onChange={e => patch(f.uid, { days: e.target.value })} />
                        days after the student registers
                      </div>
                    )}
                    {f.when === 'date' && (
                      <input aria-label="Due date" className={INPUT} type="date" value={f.date} onChange={e => patch(f.uid, { date: e.target.value })} />
                    )}
                  </div>
                ))}
                <button type="button" onClick={() => setCustom(list => [...list, newDraft()])}
                  className="w-full py-2 rounded-md border border-dashed border-[var(--border-strong)] text-xs font-bold text-[var(--text-secondary)] hover:border-gold hover:text-gold-ink transition-colors flex items-center justify-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Add custom payment
                </button>
                {unusedSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono uppercase text-[var(--text-muted)] mr-1">Quick add</span>
                    {unusedSuggestions.map(name => (
                      <button key={name} type="button" onClick={() => setCustom(list => [...list, newDraft(name)])}
                        className="px-2.5 py-1 rounded-md bg-hover hover:bg-hover-strong text-[11px] font-semibold text-[var(--text-secondary)] transition-colors">
                        + {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Total */}
            <div className="p-3 rounded-md bg-inset text-xs space-y-1.5">
              {monthlyOn && <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Monthly ({months} × {amount ? birr(amount) : '—'})</span><span className="font-mono">{amount ? birr(monthlyTotal) : '—'}</span></div>}
              {custom.length > 0 && <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Custom payments ({custom.length})</span><span className="font-mono">{birr(customTotal)}</span></div>}
              <div className="pt-1.5 border-t border-[var(--border-default)] flex justify-between font-bold text-[var(--text-primary)]">
                <span>Total per student</span><span className="font-mono">{birr(monthlyTotal + customTotal)}</span>
              </div>
            </div>
            {plan.hasPlan && (
              <p className="text-[11px] text-[var(--text-muted)]">Changes apply to payments not yet submitted; payments already sent keep their amount. A removed custom payment stays in the history of students who already paid it.</p>
            )}
          </DetailBody>
        </>
      )}
    </DetailPanel>
  );
}

// ── Payment review ───────────────────────────────────────────────────────────────

function PaymentPanel({
  payment, onClose, onReviewed, onError,
}: {
  payment: FeePayment | null;
  onClose: () => void;
  onReviewed: (p: FeePayment, text: string) => void;
  onError: (text: string) => void;
}) {
  const [receipt, setReceipt] = useState<{ url?: string; isPdf?: boolean; error?: string } | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRejecting(false);
    setReason('');
    setReceipt(null);
    if (!payment?.hasReceipt) return;
    let url: string | undefined;
    let cancelled = false;
    fetchFeeReceiptUrl(payment.id, 'admin')
      .then(r => { url = r.url; if (!cancelled) setReceipt(r); })
      .catch(e => { if (!cancelled) setReceipt({ error: errorText(e, 'Could not load the receipt.') }); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [payment?.id, payment?.hasReceipt]);

  const act = async (action: 'approve' | 'reject' | 'restore') => {
    if (!payment) return;
    setBusy(true);
    try {
      const updated = await reviewFeePayment(payment.id, action, action === 'reject' ? reason.trim() : undefined);
      onReviewed(updated, action === 'approve'
        ? `${payment.studentName}'s payment for ${itemLabel(payment)} is confirmed.`
        : action === 'reject'
        ? `${payment.studentName}'s payment was rejected. They can submit a new receipt.`
        : `${payment.studentName}'s payment was restored to Pending.`);
      setRejecting(false);
    } catch (e) {
      onError(errorText(e, 'Could not update the payment.'));
    } finally {
      setBusy(false);
    }
  };

  const late = payment?.submittedAt && payment.submittedAt.slice(0, 10) > payment.dueDate;
  const pending = payment?.status === 'Pending Verification';

  return (
    <DetailPanel
      open={!!payment}
      onClose={onClose}
      label={payment ? `Payment ${payment.id}` : 'Payment'}
      footer={payment && (pending ? (
        rejecting ? (
          <div className="w-full space-y-2">
            <textarea className={`${INPUT} min-h-16 text-xs`} value={reason} onChange={e => setReason(e.target.value)} placeholder="Why? The student sees this (e.g. receipt is blurry, wrong amount)." autoFocus />
            <div className="flex gap-2">
              <button onClick={() => void act('reject')} disabled={busy} className="flex-1 py-2.5 rounded-md bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60">
                <XCircle className="w-4 h-4" /> Reject payment
              </button>
              <button onClick={() => setRejecting(false)} className="py-2.5 px-4 rounded-md bg-hover text-[var(--text-primary)] font-semibold text-xs">Back</button>
            </div>
          </div>
        ) : (
          <>
            <button onClick={() => void act('approve')} disabled={busy} className="flex-1 py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60">
              {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Confirm payment
            </button>
            <button onClick={() => setRejecting(true)} disabled={busy} className="flex-1 py-2.5 rounded-md bg-red-600/80 hover:bg-red-600 text-white font-bold text-xs flex items-center justify-center gap-1.5">
              <XCircle className="w-4 h-4" /> Reject
            </button>
          </>
        )
      ) : (
        <button onClick={() => void act('restore')} disabled={busy} className="w-full py-2.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60">
          <RotateCcw className="w-4 h-4" /> Restore to Pending
        </button>
      ))}
    >
      {payment && (
        <>
          <DetailHeader
            icon={<CreditCard />}
            eyebrow={payment.id}
            title={payment.studentName ?? payment.studentId}
            onClose={onClose}
            badge={<span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${installmentTone[payment.status]}`}>{payment.status}</span>}
          />
          <DetailBody>
            <div className="p-4 rounded-md bg-inset flex items-end justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">{itemLabel(payment)}</div>
                <div className="text-2xl font-mono font-bold text-[var(--text-primary)] mt-1">{birr(payment.amount)}</div>
              </div>
              {late && <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-danger text-[10px] font-bold">Paid after due date</span>}
            </div>
            <DetailSection title="Payment" rows={[
              ['Student', `${payment.studentName} · ${payment.studentId}`],
              ['Phone', payment.studentPhone],
              ['Program', payment.program],
              ['For', payment.kind === 'custom' ? `${itemLabel(payment)} (custom payment)` : itemLabel(payment)],
              ['Due date', dateLabel(payment.dueDate)],
              ['Submitted', payment.submittedAt ? new Date(payment.submittedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : null],
              ['Paid via', payment.paymentMethod],
              ['Reference', payment.reference],
            ]} />
            {payment.note && <DetailSection title="Student's note"><DetailText>{payment.note}</DetailText></DetailSection>}
            {payment.status === 'Rejected' && payment.rejectionReason && (
              <DetailSection title="Rejection reason"><DetailText>{payment.rejectionReason}</DetailText></DetailSection>
            )}
            <DetailSection title="Receipt">
              {!payment.hasReceipt ? <p className="text-xs text-[var(--text-muted)]">No receipt uploaded.</p>
                : !receipt ? <div className="h-40 rounded-md bg-inset flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]"><Loader2 className="w-4 h-4 animate-spin" /> Loading receipt…</div>
                : receipt.error ? <p className="text-xs text-warning">{receipt.error}</p>
                : receipt.isPdf ? <a href={receipt.url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-gold-ink underline">Open the PDF receipt</a>
                : (
                  <a href={receipt.url} target="_blank" rel="noopener noreferrer" className="block rounded-md overflow-hidden border border-[var(--border-default)] bg-inset hover:border-gold/40">
                    <img src={receipt.url} alt="Payment receipt" className="w-full max-h-[50vh] object-contain" />
                  </a>
                )}
            </DetailSection>
          </DetailBody>
        </>
      )}
    </DetailPanel>
  );
}

// ── One student's months ─────────────────────────────────────────────────────────

function StudentSchedulePanel({ student, onClose }: { student: StudentFeeRow | null; onClose: () => void }) {
  return (
    <DetailPanel open={!!student} onClose={onClose} label={student ? `${student.name}, payments` : 'Payments'}>
      {student && (
        <>
          <DetailHeader icon={student.name.charAt(0)} eyebrow={student.studentId} title={student.name} onClose={onClose}
            badge={<p className="text-xs text-[var(--text-secondary)]">{student.program}</p>} />
          <DetailBody>
            <div className="grid grid-cols-3 gap-3">
              {[['Paid', birr(student.paid), 'text-success'], ['Outstanding', birr(student.outstanding), 'text-warning'], ['Payments', `${student.itemsPaid}/${student.items}`, 'text-[var(--text-primary)]']].map(([k, v, tone]) => (
                <div key={k} className="p-3 rounded-md bg-inset">
                  <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">{k}</div>
                  <div className={`text-sm font-mono font-bold mt-1 ${tone}`}>{v}</div>
                </div>
              ))}
            </div>
            <DetailSection title={<><CalendarDays className="w-3.5 h-3.5" /> All payments by due date</>}>
              {student.installments.length ? (
                <ol className="rounded-md bg-inset divide-y divide-[var(--border-subtle)]">
                  {student.installments.map(i => (
                    <li key={i.key} className="p-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          {itemLabel(i)}
                          {i.kind === 'custom' && <span className="px-1.5 py-px rounded bg-hover text-[9px] font-mono uppercase text-[var(--text-muted)]">Custom</span>}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">Due {dateLabel(i.dueDate)}{i.paymentId ? ` · ${i.paymentId}` : ''}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-[var(--text-primary)]">{birr(i.amount)}</div>
                        <span className={`inline-block mt-0.5 px-2 py-px rounded-full text-[10px] font-bold ${installmentTone[i.status]}`}>{i.status}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-xs text-[var(--text-muted)]">This student's program has no payments set up.</p>}
            </DetailSection>
            <DetailSection title="Student" rows={[['Phone', student.phone], ['Registered', dateLabel(student.regDate)], ['Status', student.status]]} />
          </DetailBody>
        </>
      )}
    </DetailPanel>
  );
}

export default FeesPanel;
