import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import {
  Menu, X, Globe, Sun, Moon, LogIn, LogOut, ChevronDown,
  LayoutDashboard, GraduationCap, UserCheck, Check
} from 'lucide-react';
import { Language, ThemeMode, UserAccount } from '../../types';
import { instituteInfo } from '../../data/instituteData';
import { InstallAppButton } from '../pwa/InstallAppButton';

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .56.04.82.12V9.4a6.27 6.27 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.86 4.48 6.31 6.31 0 0 0 1.86-4.47V9.03a8.16 8.16 0 0 0 4.87 1.6V7.17a4.85 4.85 0 0 1-1-.48z" />
  </svg>
);

const LANGUAGES: { code: Language; native: string }[] = [
  { code: 'en', native: 'English' },
  { code: 'am', native: 'አማርኛ' },
  { code: 'om', native: 'Afaan Oromoo' },
];

interface NavbarProps {
  currentLang: Language;
  onChangeLang: (lang: Language) => void;
  onOpenContact: () => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  user?: UserAccount | null;
  onSignOut: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentLang,
  onChangeLang,
  onOpenContact,
  themeMode,
  onChangeTheme,
  user,
  onSignOut,
}) => {
  const navigate = useNavigate();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  // Separate refs for desktop and mobile lang dropdowns
  const desktopLangRef = useRef<HTMLDivElement>(null);
  const mobileLangRef  = useRef<HTMLDivElement>(null);
  const userRef        = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktopLang = desktopLangRef.current?.contains(target);
      const inMobileLang  = mobileLangRef.current?.contains(target);
      if (!inDesktopLang && !inMobileLang) setLangDropdownOpen(false);
      if (userRef.current && !userRef.current.contains(target)) setUserDropdownOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const navLinks = [
    { href: '#home',       label: currentLang === 'en' ? 'Home'       : currentLang === 'am' ? 'ዋና ገፅ'      : 'Fuula Duraa' },
    { href: '#about',      label: currentLang === 'en' ? 'About'      : currentLang === 'am' ? 'ስለ እኛ'      : 'Sinaa Dare' },
    { href: '#programs',   label: currentLang === 'en' ? 'Programs'   : currentLang === 'am' ? 'ትምህርቶች'     : 'Prograamota' },
    { href: '#why-us',     label: currentLang === 'en' ? 'Why Dare'   : currentLang === 'am' ? 'ለምን ደሬ'     : 'Maaliif Dare' },
    { href: '#gallery',    label: currentLang === 'en' ? 'Gallery'    : currentLang === 'am' ? 'ጋለሪ'        : 'Gaalarii' },
    { href: '#location',   label: currentLang === 'en' ? 'Location'   : currentLang === 'am' ? 'ካምፓስ አድራሻ' : 'Teessoo Mooraa' },
    { href: '#admissions', label: currentLang === 'en' ? 'Admissions' : currentLang === 'am' ? 'ምዝገባ'       : 'Galmee' },
  ];

  const dashboardHref  = user?.role === 'Admin' ? '/dashboard/admin' : user?.role === 'Instructor' ? '/dashboard/instructor' : '/dashboard/student';
  const dashboardLabel = user?.role === 'Admin' ? 'Admin Portal' : user?.role === 'Instructor' ? 'Instructor Portal' : 'Student Portal';
  const DashboardIcon  = user?.role === 'Admin' ? LayoutDashboard : user?.role === 'Instructor' ? UserCheck : GraduationCap;

  const signInLabel = currentLang === 'en' ? 'Sign In' : currentLang === 'am' ? 'ይግቡ' : 'Seenaa';
  const contactLabel = currentLang === 'en' ? 'Contact' : currentLang === 'am' ? 'አድራሻ' : 'Nu Quunnamaa';
  // The full desktop bar needs ~1120px in English and Amharic (shown from 1280px). Oromo labels are
  // ~110px longer, so in Oromo it shows from 1440px with a wider header; below that, the menu button.
  const wideNav = currentLang === 'om';

  // Shared language dropdown items JSX
  const LangDropdown = () => (
    <div className="absolute right-0 mt-2 w-44 bg-tile border border-gold/40 rounded-2xl shadow-2xl p-1.5 z-[60]">
      {LANGUAGES.map((lang) => (
        <button
          key={lang.code}
          onClick={() => { onChangeLang(lang.code); setLangDropdownOpen(false); }}
          className={`w-full px-3 py-2.5 text-left rounded-xl text-xs font-semibold flex items-center justify-between transition-all ${
            currentLang === lang.code
              ? 'bg-gold text-black'
              : 'text-ink hover:bg-gold/10'
          }`}
        >
          <span>{lang.native}</span>
          {currentLang === lang.code && <Check className="w-3 h-3" />}
        </button>
      ))}
    </div>
  );

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'bg-section/97 backdrop-blur-md shadow-md'
          : 'bg-section/95 backdrop-blur-sm'
      } border-b border-line `}
    >
      <div className={`${wideNav ? 'max-w-[1440px]' : 'max-w-7xl'} mx-auto px-3 min-[340px]:px-4 sm:px-6 lg:px-8`}>
        <div className={`flex items-center justify-between transition-all duration-300 ${isScrolled ? 'py-2' : 'py-3'}`}>

          {/* Logo */}
          <a href="#home" className="flex items-center gap-2 sm:gap-2.5 group focus:outline-none min-w-0">
            <img
              src="/images/dareLogo.jpeg"
              alt="Dare Institute Logo"
              className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full object-cover border border-gold/50 shadow group-hover:border-gold transition-all"
            />
            {/* Wordmark. Phones: a compact lockup, the name over a short letter-spaced tagline of the
                same width. Tablet and up: the full tagline. */}
            <div className="flex flex-col min-w-0">
              <span className="font-serif text-[14px] min-[380px]:text-[17px] sm:text-2xl leading-none sm:leading-tight font-bold tracking-tight truncate text-ink group-hover:text-gold-ink transition-colors">
                Dare Institute
              </span>
              <span className="sm:hidden mt-[3px] font-sans text-[7px] min-[380px]:text-[7.5px] leading-none uppercase font-semibold tracking-[0.12em] min-[380px]:tracking-[0.18em] text-gold-ink truncate">
                {currentLang === 'en' ? 'Beauty Training' : currentLang === 'am' ? 'የውበት ማሰልጠኛ' : 'Leenjii Miidhaginaa'}
              </span>
              <span className="hidden sm:block text-[9px] tracking-widest text-gold-ink uppercase font-semibold font-mono leading-tight truncate">
                {currentLang === 'en' ? 'Beauty Training Institute' : currentLang === 'am' ? 'ደሬ የውበት ማሰልጠኛ ተቋም' : 'Dhaabbata Leenjii Miidhaginaa'}
              </span>
            </div>
          </a>

          {/* Desktop nav links */}
          <nav className={`hidden ${wideNav ? 'min-[1440px]:block' : 'xl:block'}`}>
            <ul className="flex gap-4 2xl:gap-5 whitespace-nowrap text-[11px] tracking-wider uppercase font-semibold text-body ">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="hover:text-ink border-b-2 border-transparent hover:border-gold pb-0.5 transition-all">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Desktop controls */}
          <div className={`hidden ${wideNav ? 'min-[1440px]:flex' : 'xl:flex'} items-center gap-2 shrink-0 [&_a]:whitespace-nowrap [&_button]:whitespace-nowrap`}>
            {/* Theme */}
            <button
              type="button"
              onClick={() => onChangeTheme(themeMode === 'light' ? 'dark' : 'light')}
              className="p-1.5 rounded-lg bg-black/5 dark:bg-white/10 border border-gold/40 text-gold-ink hover:bg-gold hover:text-black transition-all"
              aria-label="Toggle Theme"
            >
              {themeMode === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            {/* Language dropdown — desktop */}
            <div ref={desktopLangRef} className="relative">
              <button
                type="button"
                onClick={() => setLangDropdownOpen((v) => !v)}
                className="p-1.5 rounded-lg bg-black/5 dark:bg-white/10 border border-gold/40 text-gold-ink hover:bg-gold hover:text-black transition-all"
                aria-label="Language"
              >
                <Globe className="w-3.5 h-3.5" />
              </button>
              {langDropdownOpen && <LangDropdown />}
            </div>

            <InstallAppButton currentLang={currentLang} />

            {/* Contact */}
            <button
              onClick={onOpenContact}
              className="px-3 py-1.5 text-[11px] uppercase tracking-wider font-semibold border border-gold text-ink hover:bg-tile transition-colors"
            >
              {contactLabel}
            </button>

            {/* Auth */}
            {user ? (
              <div ref={userRef} className="relative">
                <button
                  onClick={() => setUserDropdownOpen((v) => !v)}
                  className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-[#111111] surface-dark dark:bg-[#1A1A1E] text-white border border-gold/50 hover:border-gold transition-all"
                >
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-gold to-gold-light text-black font-bold text-[10px] flex items-center justify-center shrink-0">
                    {user.avatarUrl
                      ? <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full rounded-full object-cover" />
                      : user.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div className="text-left hidden sm:block">
                    <div className="text-xs font-bold leading-none text-gold-ink truncate max-w-[100px]">{user.fullName}</div>
                    <div className="text-[9px] font-mono text-gray-400 mt-0.5 uppercase">{user.role}</div>
                  </div>
                  <ChevronDown className="w-3 h-3 text-gray-400" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-tile border border-gold/40 rounded-2xl shadow-2xl p-2 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-white/10 mb-1">
                      <p className="font-bold text-ink truncate">{user.fullName}</p>
                      <p className="text-[10px] text-[var(--text-muted)] truncate">{user.email}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-gold/20 text-gold-ink text-[9px] font-mono font-bold uppercase">
                        {user.role} Account
                      </span>
                    </div>
                    {user.programEnrolled && (
                      <div className="px-3 py-1.5 text-[10px] text-[var(--text-muted)] font-mono">
                        Program: <span className="text-gold-ink font-semibold">{user.programEnrolled}</span>
                      </div>
                    )}
                    <button
                      onClick={() => { setUserDropdownOpen(false); navigate(dashboardHref); }}
                      className="w-full mt-1 px-3 py-2 text-left rounded-xl hover:bg-gold/10 text-gold-ink font-semibold flex items-center space-x-2 transition-all border-t border-white/10"
                    >
                      <DashboardIcon className="w-4 h-4" />
                      <span>{dashboardLabel}</span>
                    </button>
                    <button
                      onClick={() => { setUserDropdownOpen(false); onSignOut(); }}
                      className="w-full mt-1 px-3 py-2 text-left rounded-xl hover:bg-red-500/10 text-danger font-semibold flex items-center space-x-2 transition-all"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => navigate('/auth/signin')}
                className="px-3 py-1.5 text-[11px] uppercase tracking-wider font-semibold text-ink hover:text-gold-ink transition-colors flex items-center space-x-1"
              >
                <LogIn className="w-3.5 h-3.5 text-gold-ink" />
                <span>{signInLabel}</span>
              </button>
            )}
          </div>

          {/* Mobile toggle */}
          <div className={`flex ${wideNav ? 'min-[1440px]:hidden' : 'xl:hidden'} items-center gap-1.5 min-[380px]:gap-2 shrink-0`}>
            <InstallAppButton currentLang={currentLang} compact />
            {/* Below 360px this moves into the ☰ menu, so the brand name keeps its room. */}
            <button
              type="button"
              onClick={() => onChangeTheme(themeMode === 'light' ? 'dark' : 'light')}
              className="hidden min-[360px]:inline-flex p-1.5 rounded-lg border border-gold/40 text-gold-ink hover:bg-gold hover:text-black transition-all"
              aria-label="Toggle Theme"
            >
              {themeMode === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Language dropdown — mobile (separate ref) */}
            <div ref={mobileLangRef} className="relative">
              <button
                type="button"
                onClick={() => setLangDropdownOpen((v) => !v)}
                className="p-1.5 rounded-lg border border-gold/40 text-gold-ink hover:bg-gold hover:text-black transition-all"
                aria-label="Language"
              >
                <Globe className="w-4 h-4" />
              </button>
              {langDropdownOpen && <LangDropdown />}
            </div>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 text-ink hover:text-gold-ink"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className={`${wideNav ? 'min-[1440px]:hidden' : 'xl:hidden'} bg-tile border-t border-gold/20 px-4 pt-3 pb-6 space-y-4 shadow-xl md:absolute md:right-6 md:top-full md:mt-2 md:w-80 md:rounded-2xl md:border md:border-gold/30 md:pb-4 md:max-h-[calc(100vh-6rem)] md:overflow-y-auto`}>
          <nav>
            <ul className="flex flex-col space-y-2 text-sm tracking-wider uppercase font-semibold text-ink ">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block py-1.5 hover:text-gold-ink transition-colors border-l-2 border-transparent hover:border-gold pl-2"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="pt-3 border-t border-gold/30 flex flex-col space-y-3">
            {/* Theme toggle for the narrowest phones, where it doesn't fit in the header */}
            <button
              type="button"
              onClick={() => onChangeTheme(themeMode === 'light' ? 'dark' : 'light')}
              className="min-[360px]:hidden w-full py-2.5 text-xs uppercase tracking-wider font-semibold border border-gold/40 text-ink hover:bg-gold hover:text-black transition-colors flex items-center justify-center space-x-2 rounded-xl"
            >
              {themeMode === 'light' ? <Moon className="w-4 h-4 text-gold-ink" aria-hidden /> : <Sun className="w-4 h-4 text-gold-ink" aria-hidden />}
              <span>
                {themeMode === 'light'
                  ? (currentLang === 'en' ? 'Dark mode' : currentLang === 'am' ? 'ጨለማ ገጽታ' : 'Haala dukkanaa')
                  : (currentLang === 'en' ? 'Light mode' : currentLang === 'am' ? 'ብሩህ ገጽታ' : 'Haala ifaa')}
              </span>
            </button>
            <a
              href={instituteInfo.socialLinks.tiktok}
              target="_blank" rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-2.5 text-xs uppercase tracking-wider font-semibold bg-gold/15 border border-gold text-gold-ink hover:bg-gold hover:text-black transition-colors flex items-center justify-center space-x-2 rounded-xl"
            >
              <TikTokIcon className="w-4 h-4" />
              <span>TikTok @dere295</span>
            </a>

            {user ? (
              <div className="bg-black/5 dark:bg-white/5 p-3 rounded-2xl border border-gold/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-xs text-gold-ink">{user.fullName}</p>
                    <p className="text-[10px] text-[var(--text-muted)] font-mono">{user.email} · {user.role}</p>
                  </div>
                  <button onClick={() => { setMobileMenuOpen(false); onSignOut(); }} className="p-2 rounded-xl bg-red-500/10 text-danger hover:bg-red-500/20">
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
                <button
                  onClick={() => { setMobileMenuOpen(false); navigate(dashboardHref); }}
                  className="w-full py-2 text-xs uppercase tracking-wider font-semibold bg-gold/15 border border-gold text-gold-ink hover:bg-gold hover:text-black transition-colors flex items-center justify-center space-x-2 rounded-xl"
                >
                  <DashboardIcon className="w-3.5 h-3.5" />
                  <span>{dashboardLabel}</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setMobileMenuOpen(false); navigate('/auth/signin'); }}
                className="w-full py-2.5 text-xs uppercase tracking-wider font-semibold border border-gold text-ink hover:bg-gold hover:text-black transition-all flex items-center justify-center space-x-1.5 rounded-xl"
              >
                <LogIn className="w-3.5 h-3.5 text-gold-ink" />
                <span>{signInLabel}</span>
              </button>
            )}

            <button
              onClick={() => { setMobileMenuOpen(false); onOpenContact(); }}
              className="w-full py-2.5 text-xs uppercase tracking-wider font-semibold border border-gold text-ink hover:bg-well transition-colors text-center"
            >
              {currentLang === 'en' ? 'Contact Us' : currentLang === 'am' ? 'አድራሻና ስልክ' : 'Nu Quunnamaa'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
