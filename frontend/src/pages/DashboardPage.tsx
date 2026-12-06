import { Suspense, useEffect, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router';
import { Language, ThemeMode, UserAccount } from '@/types';
import { useTheme } from '@/components/shared/ThemeProvider';
import { USER_UPDATED_EVENT } from '@/components/dashboard/AccountSettingsCard';
import { usePageTitle } from '@/utils/usePageTitle';
import { LogoutConfirmModal } from '@/components/shared/LogoutConfirmModal';
import { SESSION_ENDED_EVENT } from '@/data/session';

export interface DashboardProps {
  currentLang: Language;
  onChangeLang: (lang: Language) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  currentUser: UserAccount | null;
  onLogout: () => void;
}

/** Shared shell for the admin, instructor and student dashboards. */
export function DashboardPage({ Dashboard }: { Dashboard: ComponentType<DashboardProps> }) {
  usePageTitle('Portal | Dare Beauty Training Institute');
  const { themeMode, setThemeMode } = useTheme();
  const [currentLang, setCurrentLang] = useState<Language>('en');
  const [user, setUser] = useState<UserAccount | null>(null);
  // Every logout button in the dashboards asks first.
  const [confirmLogout, setConfirmLogout] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem('dare_user_account');
      if (savedUser) setUser(JSON.parse(savedUser));
      const savedLang = localStorage.getItem('hc-lang') as Language | null;
      if (savedLang) setCurrentLang(savedLang);
    } catch { /* ignore */ }
  }, []);

  // Only when the server says the account no longer exists: sign in again and come back here.
  useEffect(() => {
    const onEnded = () => navigate(`/auth/signin?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`, { replace: true });
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [navigate]);

  // Settings → Sign-in Details saves the account; show the new details right away.
  useEffect(() => {
    const onUpdated = (e: Event) => setUser((e as CustomEvent<UserAccount>).detail);
    window.addEventListener(USER_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(USER_UPDATED_EVENT, onUpdated);
  }, []);

  const handleChangeLang = (lang: Language) => {
    setCurrentLang(lang);
    try { localStorage.setItem('hc-lang', lang); } catch { /* ignore */ }
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('dare_user_account');
      localStorage.removeItem('dare_auth_token');
      localStorage.removeItem('dare_chat_history');
    } catch { /* ignore */ }
    navigate('/');
  };

  return (
    // Dashboards are code-split; show an empty themed screen while one loads.
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-base)]" />}>
      <Dashboard
        currentLang={currentLang}
        onChangeLang={handleChangeLang}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        currentUser={user}
        onLogout={() => setConfirmLogout(true)}
      />
      <LogoutConfirmModal
        open={confirmLogout}
        userName={user?.fullName}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => { setConfirmLogout(false); handleLogout(); }}
      />
    </Suspense>
  );
}
