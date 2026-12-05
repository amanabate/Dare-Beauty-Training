import { useMemo, useState, type ReactNode } from 'react';
import {
  Bell, BellOff, CheckCheck, CreditCard, Download, Mail, MailOpen, MessageSquare,
  Search, ShieldCheck, Trash2, UserPlus, ArrowRight,
} from 'lucide-react';
import { AppNotification, NotificationType } from '../../types';
import {
  useNotifications, setRead, markAllRead, removeNotifications, timeAgo, fullTime, NOTIFICATION_TYPE_LABEL,
} from '../../data/notificationsStore';
import { exportToCSV } from '../../utils/exportUtils';
import { StatCard } from './StatCard';
import {
  DetailPanel, DetailHeader, DetailBody, DetailSection, DetailText, rowProps, stopRowClick, rowTitleClass,
} from './DetailPanel';

const TYPE_STYLE: Record<NotificationType, { icon: ReactNode; badge: string }> = {
  application: { icon: <UserPlus />, badge: 'bg-emerald-500/15 text-success' },
  inquiry: { icon: <MessageSquare />, badge: 'bg-gold/15 text-gold-ink' },
  payment: { icon: <CreditCard />, badge: 'bg-amber-500/15 text-warning' },
  system: { icon: <ShieldCheck />, badge: 'bg-blue-500/15 text-info' },
};

const PRIORITY_STYLE = {
  high: 'bg-red-500/15 text-danger',
  medium: 'bg-amber-500/15 text-warning',
  low: 'bg-inset text-[var(--text-muted)]',
} as const;

const TAB_LABEL: Record<string, string> = {
  admissions: 'Admissions',
  finance: 'Finance',
  fees: 'Fees',
  students: 'Students',
};

type TypeFilter = 'all' | NotificationType;
type ReadFilter = 'all' | 'unread' | 'read';

const TypeIcon = ({ type }: { type: NotificationType }) => (
  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4 ${TYPE_STYLE[type].badge}`}>
    {TYPE_STYLE[type].icon}
  </span>
);

/**
 * Admin Notifications page: the full list behind the header bell, with filters, search,
 * read/unread, delete, bulk actions, CSV export and a details panel for each notification.
 */
export function NotificationsPanel({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const notifications = useNotifications();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const counts = useMemo(() => {
    const byType = { application: 0, inquiry: 0, payment: 0, system: 0 } as Record<NotificationType, number>;
    notifications.forEach(n => { byType[n.type] += 1; });
    return { total: notifications.length, unread: notifications.filter(n => !n.isRead).length, byType };
  }, [notifications]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notifications.filter(n =>
      (typeFilter === 'all' || n.type === typeFilter) &&
      (readFilter === 'all' || (readFilter === 'unread' ? !n.isRead : n.isRead)) &&
      (!q || n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)),
    );
  }, [notifications, typeFilter, readFilter, query]);

  // Selection only counts rows that still exist and are shown
  const selectedIds = visible.filter(n => selected.has(n.id)).map(n => n.id);
  const allShownSelected = visible.length > 0 && selectedIds.length === visible.length;

  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allShownSelected ? new Set() : new Set(visible.map(n => n.id)));

  const open = (n: AppNotification) => {
    setOpenId(n.id);
    if (!n.isRead) setRead([n.id], true);
  };
  const current = notifications.find(n => n.id === openId) ?? null;

  const deleteSelected = () => {
    removeNotifications(selectedIds);
    setSelected(new Set());
    setConfirmDelete(false);
  };

  const exportCsv = () =>
    exportToCSV(
      'Notifications',
      ['Title', 'Message', 'Type', 'Priority', 'Status', 'Received'],
      visible.map(n => [n.title, n.message, NOTIFICATION_TYPE_LABEL[n.type], n.priority, n.isRead ? 'Read' : 'Unread', fullTime(n)]),
    );

  const typeChips: { id: TypeFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.total },
    { id: 'application', label: 'Applications', count: counts.byType.application },
    { id: 'inquiry', label: 'Inquiries', count: counts.byType.inquiry },
    { id: 'payment', label: 'Payments', count: counts.byType.payment },
    { id: 'system', label: 'System', count: counts.byType.system },
  ];

  const btn = 'px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-4 border-b border-[var(--border-default)] flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Notifications</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Applications, inquiries, payments and system events, newest first.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={markAllRead}
            disabled={counts.unread === 0}
            className={`${btn} bg-gold text-black hover:bg-gold-light`}
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </button>
          <button
            onClick={exportCsv}
            disabled={visible.length === 0}
            className={`${btn} bg-[var(--bg-glass)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-hover`}
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Total" value={counts.total} icon={<Bell />} tone="neutral" />
        <StatCard label="Unread" value={counts.unread} icon={<Mail />} tone={counts.unread ? 'gold' : 'neutral'} />
        <StatCard label="Applications" value={counts.byType.application} icon={<UserPlus />} tone="success" />
        <StatCard label="Inquiries" value={counts.byType.inquiry} icon={<MessageSquare />} tone="info" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 p-1 rounded-2xl bg-inset">
          {typeChips.map(c => (
            <button
              key={c.id}
              onClick={() => setTypeFilter(c.id)}
              aria-pressed={typeFilter === c.id}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                typeFilter === c.id ? 'bg-gold text-black' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-hover'
              }`}
            >
              {c.label}
              <span className={`font-mono text-[10px] ${typeFilter === c.id ? 'text-black/70' : 'text-[var(--text-muted)]'}`}>{c.count}</span>
            </button>
          ))}
        </div>

        <select
          value={readFilter}
          onChange={e => setReadFilter(e.target.value as ReadFilter)}
          aria-label="Read status"
          className="bg-[var(--bg-input)] text-xs px-3 py-2 rounded-xl border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
        >
          <option value="all">All statuses</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>

        <div className="relative flex-1 min-w-[12rem]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-secondary)]" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search notifications..."
            className="w-full bg-[var(--bg-input)] text-xs pl-8 pr-4 py-2 rounded-xl border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-gold"
          />
        </div>
      </div>

      {/* Bulk actions */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-gold/10 border border-gold/30 text-xs">
          <span className="font-semibold text-[var(--text-primary)] mr-auto">{selectedIds.length} selected</span>
          <button onClick={() => setRead(selectedIds, true)} className={`${btn} hover:bg-hover text-[var(--text-primary)]`}>
            <MailOpen className="w-3.5 h-3.5" /> Mark read
          </button>
          <button onClick={() => setRead(selectedIds, false)} className={`${btn} hover:bg-hover text-[var(--text-primary)]`}>
            <Mail className="w-3.5 h-3.5" /> Mark unread
          </button>
          {confirmDelete ? (
            <>
              <button onClick={deleteSelected} className={`${btn} bg-red-600 text-white hover:bg-red-700`}>
                <Trash2 className="w-3.5 h-3.5" /> Delete {selectedIds.length}
              </button>
              <button onClick={() => setConfirmDelete(false)} className={`${btn} hover:bg-hover text-[var(--text-secondary)]`}>Cancel</button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className={`${btn} text-danger hover:bg-red-500/10`}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>
      )}

      {/* List */}
      {visible.length === 0 ? (
        <div className="p-12 text-center rounded-3xl border-2 border-dashed border-[var(--border-default)] bg-[var(--bg-glass)]">
          <BellOff className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3" />
          <h3 className="text-sm font-bold text-[var(--text-primary)] mb-1">
            {counts.total === 0 ? 'No notifications yet' : 'Nothing matches these filters'}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {counts.total === 0
              ? 'New applications and inquiries from the website will appear here.'
              : 'Try another type, status or search.'}
          </p>
        </div>
      ) : (
        <div className="bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-3xl border border-[var(--border-default)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                <th className="p-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={allShownSelected}
                    onChange={toggleAll}
                    aria-label="Select all shown notifications"
                    className="accent-[var(--color-gold)] w-3.5 h-3.5 cursor-pointer"
                  />
                </th>
                <th className="p-3.5">Notification</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5 hidden xl:table-cell">Priority</th>
                <th className="p-3.5">Received</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visible.map(n => (
                <tr
                  key={n.id}
                  {...rowProps(() => open(n), {
                    selected: openId === n.id,
                    label: `${n.title}, view details`,
                    className: n.isRead ? '' : 'bg-gold/[0.04]',
                  })}
                >
                  <td className="p-3.5" {...stopRowClick}>
                    <input
                      type="checkbox"
                      checked={selected.has(n.id)}
                      onChange={() => toggle(n.id)}
                      aria-label={`Select ${n.title}`}
                      className="accent-[var(--color-gold)] w-3.5 h-3.5 cursor-pointer"
                    />
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-start gap-3 min-w-[18rem] max-w-[36rem]">
                      <TypeIcon type={n.type} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!n.isRead && <span className="w-2 h-2 rounded-full bg-gold shrink-0" aria-label="Unread" />}
                          <span className={`${n.isRead ? 'font-medium text-[var(--text-secondary)]' : 'font-bold text-[var(--text-primary)]'} ${rowTitleClass}`}>
                            {n.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 line-clamp-1">{n.message}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${TYPE_STYLE[n.type].badge}`}>
                      {NOTIFICATION_TYPE_LABEL[n.type]}
                    </span>
                  </td>
                  <td className="p-3.5 whitespace-nowrap hidden xl:table-cell">
                    <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${PRIORITY_STYLE[n.priority]}`}>
                      {n.priority}
                    </span>
                  </td>
                  <td className="p-3.5 whitespace-nowrap font-mono text-[var(--text-secondary)]" title={fullTime(n)}>{timeAgo(n)}</td>
                  <td className="p-3.5" {...stopRowClick}>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => setRead([n.id], !n.isRead)}
                        title={n.isRead ? 'Mark as unread' : 'Mark as read'}
                        aria-label={n.isRead ? 'Mark as unread' : 'Mark as read'}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-gold-ink hover:bg-hover transition-colors"
                      >
                        {n.isRead ? <Mail className="w-3.5 h-3.5" /> : <MailOpen className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => removeNotifications([n.id])}
                        title="Delete"
                        aria-label="Delete"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-danger hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Details */}
      <DetailPanel
        open={!!current}
        onClose={() => setOpenId(null)}
        label={current ? current.title : 'Notification'}
        footer={current && (
          <>
            {current.tab && onNavigate && (
              <button
                onClick={() => { setOpenId(null); onNavigate(current.tab!); }}
                className={`${btn} bg-gold text-black hover:bg-gold-light flex-1 justify-center`}
              >
                Open in {TAB_LABEL[current.tab] ?? current.tab} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => { setRead([current.id], false); setOpenId(null); }}
              className={`${btn} bg-[var(--bg-glass)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-hover`}
            >
              <Mail className="w-3.5 h-3.5" /> Mark unread
            </button>
            <button
              onClick={() => { removeNotifications([current.id]); setOpenId(null); }}
              className={`${btn} text-danger border border-red-500/30 hover:bg-red-500/10`}
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </>
        )}
      >
        {current && (
          <>
            <DetailHeader
              icon={TYPE_STYLE[current.type].icon}
              eyebrow={NOTIFICATION_TYPE_LABEL[current.type].toUpperCase()}
              title={current.title}
              onClose={() => setOpenId(null)}
            />
            <DetailBody>
              <DetailSection title="Message">
                <DetailText>{current.message}</DetailText>
              </DetailSection>
              <DetailSection
                title="Details"
                rows={[
                  ['Type', NOTIFICATION_TYPE_LABEL[current.type]],
                  ['Priority', <span className="capitalize">{current.priority}</span>],
                  ['Received', fullTime(current)],
                  ['Related page', current.tab ? (TAB_LABEL[current.tab] ?? current.tab) : null],
                ]}
              />
            </DetailBody>
          </>
        )}
      </DetailPanel>
    </div>
  );
}
