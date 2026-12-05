import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle, ArrowDown, ArrowUp, CheckCircle2, Eye, EyeOff, Image as ImageIcon, Landmark,
  LayoutGrid, List, Loader2, Pencil, Plus, RefreshCw, Smartphone, Trash2, Upload, X,
} from 'lucide-react';
import {
  BUILT_IN_LOGOS, PaymentAccount, PaymentAccountApiError, PaymentAccountInput, createPaymentAccount,
  deletePaymentAccount, listAdminPaymentAccounts, logoFileToDataUrl, updatePaymentAccount,
} from '../../data/paymentAccounts';
import { BankMark } from '../modals/PaymentMethodPicker';
import { DetailBody, DetailHeader, DetailPanel, DetailSection, rowProps, rowTitleClass, stopRowClick } from './DetailPanel';

const FC = 'w-full p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-xs outline-none focus:border-gold transition-all';
const LC = 'block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]';
const VIEW_KEY = 'dare_payment_accounts_view';
const FORM_ID = 'payment-account-form';

const EMPTY: PaymentAccountInput = {
  name: '',
  shortName: '',
  type: 'bank',
  color: '#C9A227',
  logo: null,
  accountName: 'Dare Beauty Training Institute',
  accountNumber: '',
  status: 'Active',
};

/** Field errors from the server, by request key. */
type FieldErrors = Record<string, string[]>;
type View = 'table' | 'cards';
/** What the right-side panel shows. */
type PanelState = { mode: 'view' | 'edit'; id: string } | { mode: 'new' } | null;

const numberLabel = (a: Pick<PaymentAccount, 'type'>) => (a.type === 'mobile' ? 'Mobile money number' : 'Account number');

function StatusBadge({ hidden }: { hidden: boolean }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
      hidden ? 'bg-hover border-[var(--border-default)] text-[var(--text-muted)]' : 'bg-emerald-500/10 border-emerald-500/30 text-success'
    }`}>
      {hidden ? 'Hidden' : 'Shown'}
    </span>
  );
}

function TypeLabel({ account }: { account: Pick<PaymentAccount, 'type'> }) {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
      {account.type === 'mobile' ? <Smartphone className="w-3 h-3" /> : <Landmark className="w-3 h-3" />}
      {account.type === 'mobile' ? 'Mobile money' : 'Bank'}
    </span>
  );
}

/**
 * Finance → Payment Accounts. The admin edits where applicants pay the registration fee and
 * adds new options; the Enrollment Application form shows exactly this list (Active ones).
 * Shown as a table or as cards; a row or card opens its details in the right-side panel,
 * where it is also edited.
 */
export function PaymentAccountsPanel() {
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [panel, setPanel] = useState<PanelState>(null);
  const [confirmDelete, setConfirmDelete] = useState<PaymentAccount | null>(null);
  const [view, setView] = useState<View>(() => {
    try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table'; } catch { return 'table'; }
  });

  const changeView = (v: View) => {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setAccounts(await listAdminPaymentAccounts());
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load payment accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const flash = (tone: 'ok' | 'error', text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(n => (n?.text === text ? null : n)), 4000);
  };

  const sortList = (list: PaymentAccount[]) => [...list].sort((p, q) => p.sortOrder - q.sortOrder);
  const replace = (a: PaymentAccount) => setAccounts(list => sortList(list.map(x => (x.id === a.id ? a : x))));

  const toggleHidden = async (a: PaymentAccount) => {
    setBusyId(a.id);
    try {
      const updated = await updatePaymentAccount(a.id, { status: a.status === 'Active' ? 'Hidden' : 'Active' });
      replace(updated);
      flash('ok', updated.status === 'Active' ? `${a.shortName} is shown on the application form again.` : `${a.shortName} is hidden from the application form.`);
    } catch (e) {
      flash('error', e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setBusyId(null);
    }
  };

  // Swap sort order with the neighbour above or below.
  const move = async (index: number, dir: -1 | 1) => {
    const a = accounts[index];
    const b = accounts[index + dir];
    if (!a || !b) return;
    setBusyId(a.id);
    try {
      const aOrder = b.sortOrder === a.sortOrder ? a.sortOrder + dir : b.sortOrder;
      const [ua, ub] = await Promise.all([
        updatePaymentAccount(a.id, { sortOrder: aOrder }),
        updatePaymentAccount(b.id, { sortOrder: a.sortOrder }),
      ]);
      setAccounts(list => sortList(list.map(x => (x.id === ua.id ? ua : x.id === ub.id ? ub : x))));
    } catch (e) {
      flash('error', e instanceof Error ? e.message : 'Could not reorder.');
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async () => {
    if (!confirmDelete) return;
    const a = confirmDelete;
    setBusyId(a.id);
    try {
      await deletePaymentAccount(a.id);
      setAccounts(list => list.filter(x => x.id !== a.id));
      flash('ok', `${a.name} was deleted.`);
      setConfirmDelete(null);
      setPanel(p => (p && 'id' in p && p.id === a.id ? null : p));
    } catch (e) {
      flash('error', e instanceof Error ? e.message : 'Could not delete.');
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = accounts.filter(a => a.status === 'Active').length;
  const panelAccount = panel && 'id' in panel ? accounts.find(a => a.id === panel.id) ?? null : null;
  const openView = (a: PaymentAccount) => setPanel({ mode: 'view', id: a.id });
  const openEdit = (a: PaymentAccount) => setPanel({ mode: 'edit', id: a.id });
  const closePanel = () => setPanel(null);

  /** Hide/show, move and delete buttons, shared by the table and the cards. */
  const rowActions = (a: PaymentAccount, i: number) => {
    const busy = busyId === a.id;
    const hidden = a.status === 'Hidden';
    return (
      <>
        <IconButton label={`Edit ${a.name}`} onClick={() => openEdit(a)} disabled={busy}>
          <Pencil className="w-3.5 h-3.5" />
        </IconButton>
        <IconButton label={hidden ? `Show ${a.shortName} on the form` : `Hide ${a.shortName} from the form`} onClick={() => void toggleHidden(a)} disabled={busy}>
          {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </IconButton>
        <IconButton label="Move up" onClick={() => void move(i, -1)} disabled={busy || i === 0}>
          <ArrowUp className="w-3.5 h-3.5" />
        </IconButton>
        <IconButton label="Move down" onClick={() => void move(i, 1)} disabled={busy || i === accounts.length - 1}>
          <ArrowDown className="w-3.5 h-3.5" />
        </IconButton>
        <IconButton label={`Delete ${a.name}`} onClick={() => setConfirmDelete(a)} disabled={busy} danger>
          <Trash2 className="w-3.5 h-3.5" />
        </IconButton>
      </>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold font-serif text-[var(--text-primary)]">Payment Accounts</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 max-w-xl">
            Where applicants pay the registration fee. The Enrollment Application shows these options in this order;
            hidden ones are not offered.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Table / cards switch */}
          <div role="group" aria-label="Layout" className="flex p-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-panel)]">
            {([['table', 'Table', List], ['cards', 'Cards', LayoutGrid]] as const).map(([v, label, Icon]) => (
              <button
                key={v} type="button" onClick={() => changeView(v)} aria-pressed={view === v}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  view === v ? 'bg-gold text-black shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />{label}
              </button>
            ))}
          </div>
          <button
            type="button" onClick={() => void load()} disabled={loading} aria-label="Refresh" title="Refresh"
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--border-default)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-gold/50 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button" onClick={() => setPanel({ mode: 'new' })}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold text-black text-xs font-bold hover:brightness-110 transition-all shadow-md"
          >
            <Plus className="w-4 h-4" /> Add Payment Option
          </button>
        </div>
      </div>

      {notice && (
        <div role="status" className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border ${
          notice.tone === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-success' : 'bg-red-500/10 border-red-500/30 text-danger'
        }`}>
          {notice.tone === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          {notice.text}
        </div>
      )}

      {loadError ? (
        <div className="flex items-start gap-2 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-danger">
          <AlertCircle className="w-4 h-4 shrink-0 mt-px" />
          <div>
            <p className="font-semibold">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-2 underline">Try again</button>
          </div>
        </div>
      ) : loading && accounts.length === 0 ? (
        <div className="flex items-center justify-center gap-2 p-10 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading payment accounts…
        </div>
      ) : (
        <>
          {activeCount === 0 && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-warning">
              <AlertCircle className="w-4 h-4 shrink-0 mt-px" />
              No payment option is shown on the application form. Applicants will be told to call the institute.
            </div>
          )}

          {view === 'table' ? (
            <div className="overflow-x-auto rounded-2xl border border-[var(--border-default)]">
              <table className="fits-mobile w-full text-xs">
                <thead>
                  <tr className="bg-[var(--bg-panel)] text-[var(--text-muted)] text-[10px] font-mono uppercase border-b border-[var(--border-default)]">
                    <th className="py-3 px-4 text-left w-10 hidden xl:table-cell">#</th>
                    <th className="py-3 px-4 text-left">Payment option</th>
                    <th className="py-3 px-4 text-left hidden xl:table-cell">Type</th>
                    <th className="py-3 px-4 text-left hidden sm:table-cell">Account number</th>
                    <th className="py-3 px-4 text-left hidden xl:table-cell">Account name</th>
                    <th className="py-3 px-4 text-left hidden sm:table-cell">Status</th>
                    <th className="py-3 px-4 text-right hidden md:table-cell">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {accounts.length === 0 && (
                    <tr><td colSpan={7} className="py-10 text-center text-[var(--text-muted)]">No payment options yet. Add one to show it on the application form.</td></tr>
                  )}
                  {accounts.map((a, i) => {
                    const hidden = a.status === 'Hidden';
                    return (
                      <tr
                        key={a.id}
                        {...rowProps(() => openView(a), {
                          selected: panel !== null && 'id' in panel && panel.id === a.id,
                          label: `${a.name}, ${a.accountNumber}`,
                          className: hidden ? 'opacity-60' : '',
                        })}
                      >
                        <td className="py-3 px-4 font-mono text-[var(--text-muted)] hidden xl:table-cell">{i + 1}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[9rem]">
                            <BankMark account={a} />
                            <div className="min-w-0">
                              <div className={`font-semibold text-[var(--text-primary)] truncate ${rowTitleClass}`}>{a.name}</div>
                              <div className="text-[10px] text-[var(--text-muted)] hidden sm:block">{a.shortName}</div>
                              <div className="sm:hidden font-mono text-xs font-bold text-gold-ink whitespace-nowrap mt-0.5">{a.accountNumber}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 hidden xl:table-cell"><TypeLabel account={a} /></td>
                        <td className="py-3 px-4 font-mono text-sm font-bold text-gold-ink whitespace-nowrap hidden sm:table-cell">{a.accountNumber}</td>
                        <td className="py-3 px-4 hidden xl:table-cell text-[var(--text-secondary)]">{a.accountName}</td>
                        <td className="py-3 px-4 hidden sm:table-cell"><StatusBadge hidden={hidden} /></td>
                        <td className="py-3 px-4 hidden md:table-cell" {...stopRowClick}>
                          <div className="flex items-center justify-end gap-1">
                            {busyId === a.id && <Loader2 className="w-4 h-4 animate-spin text-gold-ink" />}
                            {rowActions(a, i)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {accounts.map((a, i) => {
                const hidden = a.status === 'Hidden';
                return (
                  <div
                    key={a.id}
                    role="button" tabIndex={0}
                    onClick={() => openView(a)}
                    onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openView(a); } }}
                    aria-label={`${a.name}, ${a.accountNumber}`}
                    className={`group relative p-4 rounded-2xl border bg-[var(--bg-panel)] shadow-[var(--shadow-card)] cursor-pointer transition-all ${
                      hidden ? 'border-dashed border-[var(--border-default)] opacity-70' : 'border-[var(--border-default)] hover:border-gold/40'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <BankMark account={a} size="lg" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-sm font-bold text-[var(--text-primary)] truncate ${rowTitleClass}`}>{a.name}</span>
                          <StatusBadge hidden={hidden} />
                        </div>
                        <div className="mt-0.5"><TypeLabel account={a} /></div>
                      </div>
                      {busyId === a.id && <Loader2 className="w-4 h-4 animate-spin text-gold-ink shrink-0" />}
                    </div>
                    <div className="mt-3 p-3 rounded-xl bg-inset">
                      <div className="text-[9px] font-mono uppercase tracking-widest text-[var(--text-muted)]">{numberLabel(a)}</div>
                      <div className="font-mono text-lg font-bold text-gold-ink tracking-wider break-all">{a.accountNumber}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">{a.accountName}</div>
                    </div>
                    <div className="mt-3 flex items-center justify-end gap-1.5" {...stopRowClick}>
                      {rowActions(a, i)}
                    </div>
                  </div>
                );
              })}
              <button
                type="button" onClick={() => setPanel({ mode: 'new' })}
                className="min-h-[12rem] flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-default)] text-[var(--text-muted)] hover:border-gold/50 hover:text-gold-ink transition-all"
              >
                <Plus className="w-6 h-6" />
                <span className="text-xs font-bold">Add another payment option</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* ── Right-side panel: details, edit, add ── */}
      <DetailPanel
        open={panel !== null && (panel.mode === 'new' || !!panelAccount)}
        onClose={closePanel}
        label={panel?.mode === 'new' ? 'Add payment option' : panelAccount ? `${panelAccount.name} details` : 'Payment option'}
        footer={
          panel?.mode === 'view' && panelAccount ? (
            <>
              <button type="button" onClick={() => openEdit(panelAccount)}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-gold text-black font-bold text-xs hover:brightness-110 transition-all">
                <Pencil className="w-4 h-4" /> Edit
              </button>
              <button type="button" onClick={() => void toggleHidden(panelAccount)} disabled={busyId === panelAccount.id}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[var(--border-default)] text-[var(--text-primary)] text-xs font-semibold hover:bg-hover transition-all disabled:opacity-50">
                {panelAccount.status === 'Active' ? <><EyeOff className="w-4 h-4" /> Hide</> : <><Eye className="w-4 h-4" /> Show</>}
              </button>
              <button type="button" onClick={() => setConfirmDelete(panelAccount)}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-red-500/40 text-danger text-xs font-semibold hover:bg-red-500/10 transition-all">
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </>
          ) : undefined
        }
      >
        {panel?.mode === 'view' && panelAccount && (
          <>
            <DetailHeader
              icon={<BankMark account={panelAccount} size="lg" />}
              eyebrow={panelAccount.shortName}
              title={panelAccount.name}
              badge={<div className="mt-1"><StatusBadge hidden={panelAccount.status === 'Hidden'} /></div>}
              onClose={closePanel}
            />
            <DetailBody>
              <DetailSection title="What applicants see">
                <PreviewCard account={panelAccount} />
              </DetailSection>
              <DetailSection
                title="Details"
                rows={[
                  ['Type', panelAccount.type === 'mobile' ? 'Mobile money' : 'Bank transfer'],
                  [numberLabel(panelAccount), <span className="font-mono">{panelAccount.accountNumber}</span>],
                  ['Account name', panelAccount.accountName],
                  ['Button label', panelAccount.shortName],
                  ['On the form', panelAccount.status === 'Active' ? `Yes, position ${accounts.filter(a => a.status === 'Active').findIndex(a => a.id === panelAccount.id) + 1}` : 'No (hidden)'],
                  ['Brand colour', <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: panelAccount.color }} />{panelAccount.color}</span>],
                  ['Logo', panelAccount.logo ? (panelAccount.logo.startsWith('data:') ? 'Uploaded image' : 'Built-in') : 'Coloured badge'],
                ]}
              />
            </DetailBody>
          </>
        )}

        {(panel?.mode === 'edit' && panelAccount) || panel?.mode === 'new' ? (
          <PaymentAccountForm
            key={panel.mode === 'new' ? 'new' : panelAccount!.id}
            account={panel.mode === 'new' ? null : panelAccount}
            onCancel={() => (panel.mode === 'new' ? closePanel() : setPanel({ mode: 'view', id: panelAccount!.id }))}
            onClose={closePanel}
            onSaved={(saved, isNew) => {
              if (isNew) setAccounts(list => sortList([...list, saved]));
              else replace(saved);
              setPanel({ mode: 'view', id: saved.id });
              flash('ok', isNew ? `${saved.name} was added to the application form.` : `${saved.name} was updated. The application form now shows the new details.`);
            }}
          />
        ) : null}
      </DetailPanel>

      {confirmDelete && (
        <div className="fixed inset-0 z-[90] bg-overlay backdrop-blur-md flex items-center justify-center p-4" onClick={() => setConfirmDelete(null)}>
          <div role="alertdialog" aria-modal="true" onClick={e => e.stopPropagation()} className="bg-[var(--bg-panel)] border border-red-500/40 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <BankMark account={confirmDelete} />
              <h3 className="text-sm font-bold font-serif text-[var(--text-primary)]">Delete {confirmDelete.name}?</h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              It will be removed from the application form. To take it off the form for a while instead, use Hide.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => void doDelete()} disabled={busyId === confirmDelete.id}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-all disabled:opacity-50">
                Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(null)}
                className="py-2.5 px-4 rounded-xl bg-hover hover:bg-hover-strong text-[var(--text-primary)] text-xs font-semibold transition-all">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function IconButton({ label, onClick, disabled, danger, children }: {
  label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode;
}) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-[var(--border-default)] transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
        danger ? 'text-danger hover:bg-red-500/10 hover:border-red-500/40' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-hover'
      }`}
    >
      {children}
    </button>
  );
}

/** The gold card applicants see on the Enrollment Application. */
function PreviewCard({ account }: { account: Pick<PaymentAccount, 'logo' | 'color' | 'shortName' | 'name' | 'type' | 'accountNumber' | 'accountName'> }) {
  return (
    <div className="p-4 rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/[0.12] via-gold/[0.04] to-transparent">
      <div className="flex items-center gap-3">
        <BankMark account={account} size="lg" />
        <div className="min-w-0">
          <div className="text-sm font-bold text-[var(--text-primary)] truncate">{account.name}</div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">{account.type === 'mobile' ? 'Mobile money' : 'Bank transfer'}</div>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-gold/20">
        <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">{numberLabel(account)}</div>
        <div className="font-mono text-xl font-bold text-gold-ink tracking-wider break-all">{account.accountNumber || '—'}</div>
        <div className="text-[11px] text-[var(--text-secondary)] mt-1">{account.accountName}</div>
      </div>
    </div>
  );
}

// ── Add / edit form (inside the side panel) ───────────────────────────────────────

function PaymentAccountForm({ account, onCancel, onClose, onSaved }: {
  account: PaymentAccount | null;
  onCancel: () => void;
  onClose: () => void;
  onSaved: (saved: PaymentAccount, isNew: boolean) => void;
}) {
  const [form, setForm] = useState<PaymentAccountInput>(() =>
    account
      ? { name: account.name, shortName: account.shortName, type: account.type, color: account.color, logo: account.logo, accountName: account.accountName, accountNumber: account.accountNumber, status: account.status }
      : EMPTY,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [logoError, setLogoError] = useState('');

  const set = <K extends keyof PaymentAccountInput>(key: K, value: PaymentAccountInput[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setFieldErrors(fe => ({ ...fe, [key]: [] }));
  };

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setLogoError('');
    try {
      set('logo', await logoFileToDataUrl(file));
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : 'Could not read the image.');
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    const payload: PaymentAccountInput = {
      ...form,
      name: form.name.trim(),
      shortName: form.shortName.trim() || form.name.trim().split(/\s+/)[0],
      accountName: form.accountName.trim(),
      accountNumber: form.accountNumber.trim().replace(/\s+/g, ' '),
    };
    setSaving(true);
    try {
      const saved = account ? await updatePaymentAccount(account.id, payload) : await createPaymentAccount(payload);
      onSaved(saved, !account);
    } catch (err) {
      if (err instanceof PaymentAccountApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not save.');
      }
    } finally {
      setSaving(false);
    }
  };

  const fe = (key: string) => fieldErrors[key]?.[0];
  const FieldError = ({ k }: { k: string }) => (fe(k) ? <p className="mt-1 text-[11px] text-danger">{fe(k)}</p> : null);
  const preview = { ...form, shortName: form.shortName || form.name || '?', name: form.name || 'New option' };
  const isUpload = !!form.logo?.startsWith('data:');

  return (
    <>
      <DetailHeader
        icon={<BankMark account={preview} size="lg" />}
        eyebrow={account ? 'Edit payment option' : 'New payment option'}
        title={account ? account.name : 'Add Payment Option'}
        badge={<p className="text-[11px] text-[var(--text-muted)]">Shown to applicants on the Enrollment Application.</p>}
        onClose={onClose}
      />

      <form id={FORM_ID} onSubmit={submit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-danger">
            <AlertCircle className="w-4 h-4 shrink-0 mt-px" />{error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="pa-name" className={LC}>Bank / service name <span className="text-danger">*</span></label>
            <input id="pa-name" required maxLength={120} value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Wegagen Bank" className={FC} />
            <FieldError k="name" />
          </div>
          <div>
            <label htmlFor="pa-short" className={LC}>Short label (on the button)</label>
            <input id="pa-short" maxLength={40} value={form.shortName} onChange={e => set('shortName', e.target.value)} placeholder="e.g. Wegagen" className={FC} />
            <FieldError k="shortName" />
          </div>
        </div>

        <div>
          <span className={LC}>Type <span className="text-danger">*</span></span>
          <div className="grid grid-cols-2 gap-2">
            {([['bank', 'Bank transfer', Landmark], ['mobile', 'Mobile money', Smartphone]] as const).map(([value, label, Icon]) => (
              <button
                key={value} type="button" onClick={() => set('type', value)} aria-pressed={form.type === value}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                  form.type === value ? 'border-gold bg-gold/10 text-[var(--text-primary)]' : 'border-[var(--border-default)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4" />{label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="pa-number" className={LC}>{numberLabel(form)} <span className="text-danger">*</span></label>
            <input
              id="pa-number" required inputMode="numeric" maxLength={60} value={form.accountNumber}
              onChange={e => set('accountNumber', e.target.value.replace(/[^\d\s-]/g, ''))}
              placeholder={form.type === 'mobile' ? '09XX XXX XXX' : '1000 1234 5678 9'} className={`${FC} font-mono text-sm`}
            />
            <FieldError k="accountNumber" />
          </div>
          <div>
            <label htmlFor="pa-holder" className={LC}>Account name <span className="text-danger">*</span></label>
            <input id="pa-holder" required maxLength={255} value={form.accountName} onChange={e => set('accountName', e.target.value)} className={FC} />
            <FieldError k="accountName" />
          </div>
        </div>

        {/* Logo */}
        <div>
          <span className={LC}>Logo</span>
          <div className="flex flex-wrap gap-2">
            {BUILT_IN_LOGOS.map(l => (
              <LogoChoice key={l.src} active={form.logo === l.src} onClick={() => set('logo', l.src)} label={l.label}>
                <img src={l.src} alt="" className="w-full h-full object-contain p-0.5" />
              </LogoChoice>
            ))}
            <label
              className={`w-14 h-14 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all text-[9px] font-semibold ${
                isUpload ? 'border-gold ring-2 ring-gold/30' : 'border-dashed border-[var(--border-strong)] text-[var(--text-muted)] hover:border-gold/60 hover:text-gold-ink'
              }`}
              title="Upload a logo"
            >
              {isUpload ? <img src={form.logo!} alt="" className="w-full h-full object-contain rounded-xl bg-white p-0.5" /> : <><Upload className="w-4 h-4" />Upload</>}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => { void pickLogo(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <LogoChoice active={!form.logo} onClick={() => set('logo', null)} label="No logo (coloured badge)">
              <span className="w-full h-full rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: form.color }}>
                <ImageIcon className="w-4 h-4 opacity-80" />
              </span>
            </LogoChoice>
          </div>
          {logoError && <p className="mt-1 text-[11px] text-danger">{logoError}</p>}
          <FieldError k="logo" />
          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Uploads are shrunk to a 128px square. A square logo on a white background looks best.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="pa-color" className={LC}>Brand colour (badge when there is no logo)</label>
            <div className="flex items-center gap-2">
              <input id="pa-color" type="color" value={form.color} onChange={e => set('color', e.target.value.toUpperCase())}
                className="w-11 h-10 rounded-lg border border-[var(--border-default)] bg-transparent cursor-pointer p-0.5" />
              <span className="font-mono text-[var(--text-secondary)]">{form.color}</span>
            </div>
            <FieldError k="color" />
          </div>
          <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-input)] cursor-pointer">
            <input type="checkbox" checked={form.status === 'Active'} onChange={e => set('status', e.target.checked ? 'Active' : 'Hidden')} className="accent-gold w-4 h-4" />
            <span className="font-semibold text-[var(--text-primary)]">Show on the application form</span>
          </label>
        </div>

        <div>
          <span className={LC}>Preview (what applicants see)</span>
          <PreviewCard account={preview} />
        </div>
      </form>

      {/* Footer, kept outside the scrolling form so Save is always visible */}
      <div className="p-5 border-t border-[var(--border-default)] flex gap-2">
        <button type="submit" form={FORM_ID} disabled={saving}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-gold text-black font-bold text-xs hover:brightness-110 transition-all disabled:opacity-50">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {account ? 'Save Changes' : 'Add Payment Option'}
        </button>
        <button type="button" onClick={onCancel}
          className="flex items-center gap-1.5 py-3 px-5 rounded-xl bg-hover hover:bg-hover-strong text-[var(--text-primary)] text-xs font-semibold transition-all">
          <X className="w-3.5 h-3.5" /> Cancel
        </button>
      </div>
    </>
  );
}

function LogoChoice({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button" onClick={onClick} aria-pressed={active} aria-label={label} title={label}
      className={`w-14 h-14 rounded-xl border bg-white p-1.5 transition-all ${
        active ? 'border-gold ring-2 ring-gold/40' : 'border-[var(--border-default)] hover:border-gold/50'
      }`}
    >
      {children}
    </button>
  );
}
