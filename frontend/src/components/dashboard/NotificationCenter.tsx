import React, { useState, useEffect, useRef } from 'react';
import {
  useNotifications, pushNotification, setRead, markAllRead, removeNotifications, clearNotifications, timeAgo,
} from '../../data/notificationsStore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, 
  X, 
  CheckCheck, 
  Trash2, 
  UserPlus, 
  MessageSquare, 
  ShieldCheck, 
  CreditCard, 
  Clock, 
  ChevronRight,
  Plus
} from 'lucide-react';
import { AppNotification, NotificationType, Language } from '../../types';

interface NotificationCenterProps {
  currentLang?: Language;
  onOpenReportsModal?: () => void;
  onOpenApply?: () => void;
  /** Opens the full Notifications page (admin). */
  onOpenAll?: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  currentLang = 'en',
  onOpenReportsModal,
  onOpenAll,
}) => {
  const notifications = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'application' | 'inquiry' | 'system'>('all');
  const [toastNotification, setToastNotification] = useState<AppNotification | null>(null);

  // Toast for notifications that arrive while the page is open (from this tab or another one)
  const newestId = notifications[0]?.id;
  const seenNewest = useRef(newestId);
  useEffect(() => {
    if (!newestId || newestId === seenNewest.current) return;
    seenNewest.current = newestId;
    const newest = notifications[0];
    if (newest.isRead) return;
    setToastNotification(newest);
    const t = setTimeout(() => setToastNotification(null), 6000);
    return () => clearTimeout(t);
  }, [newestId, notifications]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const filteredNotifications = notifications.filter(n => {
    if (activeTab === 'unread') return !n.isRead;
    if (activeTab === 'application') return n.type === 'application';
    if (activeTab === 'inquiry') return n.type === 'inquiry';
    if (activeTab === 'system') return n.type === 'system' || n.type === 'payment';
    return true;
  });

  const markAsRead = (id: string) => setRead([id], true);
  const markAllAsRead = markAllRead;
  const deleteNotification = (id: string) => removeNotifications([id]);
  const clearAll = clearNotifications;

  // Simulate incoming real-time notification
  const handleSimulateAlert = () => {
    const sampleNames = ['Sileshi Bekele', 'Aster Awoke', 'Yared Worku', 'Tigist Zewde', 'Dawit Desta'];
    const sampleCourses = ['Barbering & Men\'s Grooming', 'Professional Makeup Artistry', 'Nail Technology & Nail Art', 'Hair Dressing & Styling'];
    const randomName = sampleNames[Math.floor(Math.random() * sampleNames.length)];
    const randomCourse = sampleCourses[Math.floor(Math.random() * sampleCourses.length)];

    pushNotification({
      title: 'New Student Application Received',
      message: `${randomName} just applied online for ${randomCourse}. Review application details in Admissions.`,
      type: 'application',
      priority: 'high',
      tab: 'admissions',
    });
  };

  const getTypeIcon = (type: NotificationType) => {
    switch (type) {
      case 'application':
        return <UserPlus className="w-4 h-4 text-success" />;
      case 'inquiry':
        return <MessageSquare className="w-4 h-4 text-gold-ink" />;
      case 'payment':
        return <CreditCard className="w-4 h-4 text-warning" />;
      case 'system':
      default:
        return <ShieldCheck className="w-4 h-4 text-info" />;
    }
  };

  return (
    <div className="relative inline-block font-sans">
      {/* Bell Icon Trigger */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-md bg-[var(--bg-base)] dark:bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-gold-ink border border-gold/30 hover:border-gold transition-all shadow-sm focus:outline-none"
        title="Notifications Center"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-red-600 text-[var(--text-primary)] font-mono font-bold text-[9px] leading-none shadow-md flex items-center justify-center min-w-[16px]"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </motion.span>
        )}
      </button>

      {/* Popover / Dropdown Drawer */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop for closing dropdown */}
            <div 
              className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]" 
              onClick={() => setIsOpen(false)} 
            />

            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="absolute right-0 mt-3 w-80 sm:w-96 bg-[var(--bg-panel)] border border-gold/40 rounded-lg shadow-2xl z-50 overflow-hidden flex flex-col max-h-[520px]"
            >
              {/* Header */}
              <div className="bg-[var(--bg-base)] p-4 text-[var(--text-primary)] border-b border-gold/30 flex items-center justify-between shrink-0">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-lg bg-gold/20 text-gold-ink">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
                      Notifications
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-gold text-black font-mono text-[10px] font-bold">
                          {unreadCount} unread
                        </span>
                      )}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center space-x-1">
                  <button
                    onClick={handleSimulateAlert}
                    className="p-1.5 rounded-lg bg-hover hover:bg-hover-strong text-gold-ink text-[10px] font-mono flex items-center space-x-1 transition-all"
                    title="Simulate incoming alert"
                  >
                    <Plus className="w-3 h-3" />
                    <span className="hidden sm:inline">Simulate Alert</span>
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="p-1.5 rounded-lg bg-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Filter Tabs Bar */}
              <div className="bg-[var(--bg-panel)] px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px] shrink-0 overflow-x-auto gap-1">
                <div className="flex items-center space-x-1">
                  {(['all', 'unread', 'application', 'inquiry', 'system'] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`px-2.5 py-1 rounded-lg font-semibold uppercase text-[10px] transition-all capitalize ${
                        activeTab === tab
                          ? 'bg-gold text-black font-bold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="text-[10px] text-gold-ink hover:underline font-mono shrink-0 flex items-center space-x-1"
                  >
                    <CheckCheck className="w-3 h-3" />
                    <span>Read all</span>
                  </button>
                )}
              </div>

              {/* Notifications List */}
              <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)] p-2 space-y-1">
                {filteredNotifications.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--text-muted)] space-y-2">
                    <p>No notifications found in this view.</p>
                  </div>
                ) : (
                  filteredNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`p-3 rounded-md transition-all relative group flex items-start space-x-3 ${
                        notif.isRead 
                          ? 'bg-transparent opacity-80' 
                          : 'bg-gold/5 dark:bg-gold/10 border border-gold/20'
                      }`}
                    >
                      <div className="p-2 rounded-md bg-[var(--bg-glass)] shrink-0 mt-0.5">
                        {getTypeIcon(notif.type)}
                      </div>

                      <div className="flex-1 min-w-0 pr-6">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <h4 className={`text-xs font-bold truncate ${notif.isRead ? 'text-[var(--text-primary)]' : 'text-gold-ink'}`}>
                            {notif.title}
                          </h4>
                          <span className="text-[9px] font-mono text-[var(--text-muted)] shrink-0 flex items-center space-x-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{timeAgo(notif)}</span>
                          </span>
                        </div>

                        <p className="text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2">
                          {notif.message}
                        </p>
                      </div>

                      {/* Quick item actions */}
                      <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center space-x-1 bg-[var(--bg-panel)]/95 border border-[var(--border-default)] shadow-md backdrop-blur-md p-1 rounded-lg text-[var(--text-primary)]">
                        {!notif.isRead && (
                          <button
                            onClick={() => markAsRead(notif.id)}
                            className="p-1 hover:text-gold-ink"
                            title="Mark as read"
                          >
                            <CheckCheck className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          onClick={() => deleteNotification(notif.id)}
                          className="p-1 hover:text-danger"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer Actions */}
              <div className="bg-[var(--bg-base)] p-3 px-4 border-t border-gold/30 flex items-center justify-between text-xs text-[var(--text-secondary)] shrink-0">
                <button
                  onClick={clearAll}
                  className="text-[10px] text-[var(--text-secondary)] hover:text-danger transition-colors"
                >
                  Clear all history
                </button>

                {onOpenAll && (
                  <button
                    onClick={() => { setIsOpen(false); onOpenAll(); }}
                    className="text-[10px] text-gold-ink font-bold hover:underline flex items-center space-x-1"
                  >
                    <span>View all</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}

                {onOpenReportsModal && (
                  <button
                    onClick={() => {
                      setIsOpen(false);
                      onOpenReportsModal();
                    }}
                    className="text-[10px] text-gold-ink font-bold hover:underline flex items-center space-x-1"
                  >
                    <span>View Export Center</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Floating Toast Notification Popup */}
      <AnimatePresence>
        {toastNotification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed top-20 right-6 z-50 max-w-sm w-full bg-[var(--bg-base)] text-[var(--text-primary)] border-2 border-gold rounded-md p-4 shadow-2xl flex items-start space-x-3 font-sans"
          >
            <div className="p-2 rounded-md bg-gold/20 text-gold-ink shrink-0 mt-0.5">
              <Bell className="w-5 h-5 animate-pulse" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-gold-ink uppercase tracking-wider">
                  {toastNotification.title}
                </h4>
                <button
                  onClick={() => setToastNotification(null)}
                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-[var(--text-primary)] mt-1 leading-snug">
                {toastNotification.message}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
