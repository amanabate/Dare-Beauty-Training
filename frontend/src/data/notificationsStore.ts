import { useSyncExternalStore } from 'react';
import { AppNotification, NotificationPriority, NotificationType } from '../types';

/**
 * One notification list for the whole app. The header bell and the admin Notifications page
 * both read it, so marking, deleting or adding in one place shows up in the other. It is kept
 * in localStorage, and other tabs pick up changes (an application sent from the landing page
 * in another tab appears straight away).
 */

const KEY = 'dare_notifications_v1';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

function seed(): AppNotification[] {
  return [
    {
      id: 'notif-101', type: 'application', priority: 'high', isRead: false, tab: 'admissions',
      title: 'New Student Application',
      message: 'Hawi Girma submitted an application for Professional Hair Dressing & Styling (3 Months duration).',
      timestamp: '', createdAt: minutesAgo(5),
    },
    {
      id: 'notif-102', type: 'inquiry', priority: 'medium', isRead: false,
      title: 'New Inquiry Received',
      message: 'Kaleb Tadesse asked: "Do you offer weekend shifts for Barbering & Men\'s Grooming?"',
      timestamp: '', createdAt: minutesAgo(28),
    },
    {
      id: 'notif-103', type: 'payment', priority: 'medium', isRead: true, tab: 'finance',
      title: 'Tuition Fee Payment Verified',
      message: 'Abebe Kebede completed 6,000 ETB installment payment via Telebirr (Receipt REC-88401).',
      timestamp: '', createdAt: minutesAgo(60),
    },
    {
      id: 'notif-104', type: 'system', priority: 'low', isRead: true,
      title: 'Database Backup Successful',
      message: 'System database snapshot backup completed with 100% record integrity verification.',
      timestamp: '', createdAt: minutesAgo(180),
    },
    {
      id: 'notif-105', type: 'application', priority: 'high', isRead: false, tab: 'admissions',
      title: 'New Student Application',
      message: 'Birtukan Mamo submitted an application for Makeup Artistry & Beauty Therapy.',
      timestamp: '', createdAt: minutesAgo(300),
    },
  ];
}

function load(): AppNotification[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch { /* ignore */ }
  return seed();
}

let items: AppNotification[] = load();
const listeners = new Set<() => void>();

function commit(next: AppNotification[]) {
  items = next;
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ }
  listeners.forEach(fn => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    items = load();
    listeners.forEach(fn => fn());
  });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The live notification list, newest first. */
export function useNotifications(): AppNotification[] {
  return useSyncExternalStore(subscribe, () => items, () => items);
}

export interface NewNotification {
  title: string;
  message: string;
  type: NotificationType;
  priority?: NotificationPriority;
  tab?: string;
}

/** Add a notification; returns it so callers can show a toast. */
export function pushNotification(n: NewNotification): AppNotification {
  const item: AppNotification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    priority: 'medium',
    ...n,
    timestamp: '',
    createdAt: new Date().toISOString(),
    isRead: false,
  };
  commit([item, ...items]);
  return item;
}

export const setRead = (ids: string[], isRead: boolean) => {
  const set = new Set(ids);
  commit(items.map(n => (set.has(n.id) ? { ...n, isRead } : n)));
};
export const markAllRead = () => commit(items.map(n => ({ ...n, isRead: true })));
export const removeNotifications = (ids: string[]) => {
  const set = new Set(ids);
  commit(items.filter(n => !set.has(n.id)));
};
export const clearNotifications = () => commit([]);

/** "Just now", "5 min ago", "3 h ago", "2 d ago", then the date. */
export function timeAgo(n: AppNotification): string {
  if (!n.createdAt) return n.timestamp;
  const mins = Math.floor((Date.now() - new Date(n.createdAt).getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(n.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Full date and time for the details panel. */
export const fullTime = (n: AppNotification) =>
  n.createdAt
    ? new Date(n.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : n.timestamp;

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  application: 'Application',
  inquiry: 'Inquiry',
  payment: 'Payment',
  system: 'System',
};
