import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Language, UserAccount } from '@/types';

export const PROGRAMS = [
  'Hair Dressing & Styling',
  'Barbering & Grooming',
  'Makeup Artistry',
  'Nail Care Technology',
  'Beauty Therapy & Spa',
] as const;

export type Program = typeof PROGRAMS[number];

/** Seeded demo accounts on the backend (database/seeders/UserSeeder.php). */
/** The seeded test accounts (backend/database/seeders/UserSeeder.php). */
export const DEMO_CREDENTIALS: Record<'Admin' | 'Instructor' | 'Student', { email: string; password: string }> = {
  Admin: { email: 'admin@darebeauty.edu.et', password: 'admin123' },
  Instructor: { email: 'selamawit@darebeauty.edu.et', password: 'instructor123' },
  Student: { email: 'bethlehem.worku@gmail.com', password: 'student123' },
};

/** Offline fallback when the server can't sign the demo account in. */
export const DEMO_USERS: Record<'Admin' | 'Instructor' | 'Student', UserAccount> = {
  Admin: {
    id: 'admin-001',
    fullName: 'Dare Admin',
    email: 'admin@darebeauty.edu.et',
    role: 'Admin',
    phone: '+251 911 223344',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
    joinedDate: '2024-01-15',
  },
  Instructor: {
    id: 'inst-002',
    fullName: 'Selamawit Abera',
    email: 'selamawit@darebeauty.edu.et',
    role: 'Instructor',
    phone: '+251 922 334455',
    programEnrolled: 'Advanced Hair Dressing',
    joinedDate: '2024-03-01',
  },
  Student: {
    id: 'stud-003',
    fullName: 'Bethlehem Worku',
    email: 'bethlehem.worku@gmail.com',
    role: 'Student',
    phone: '+251 933 445566',
    programEnrolled: 'Professional Hair Dressing',
    joinedDate: '2026-02-10',
  },
};

export function useAuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [currentLang, setCurrentLang] = useState<Language>('en');
  const [isLoading, setIsLoading] = useState(false);

  // Hydrate lang from localStorage on mount
  useEffect(() => {
    try {
      const lang = localStorage.getItem('hc-lang') as Language | null;
      if (lang) setCurrentLang(lang);
    } catch { /* ignore */ }
  }, []);

  const saveUserAndRedirect = (user: UserAccount, token?: string) => {
    try {
      localStorage.setItem('dare_user_account', JSON.stringify(user));
      // Never keep another account's token next to this user.
      if (token) localStorage.setItem('dare_auth_token', token);
      else localStorage.removeItem('dare_auth_token');
    } catch { /* ignore */ }
    const dest =
      searchParams.get('redirect') ||
      (user.role === 'Admin'
        ? '/dashboard/admin'
        : user.role === 'Instructor'
        ? '/dashboard/instructor'
        : user.role === 'Student'
        ? '/dashboard/student'
        : '/');
    navigate(dest);
  };

  /** Sign in against the API. */
  const apiSignIn = async (
    login: string,
    password: string,
    onError: (msg: string) => void,
  ) => {
    setIsLoading(true);
    try {
      // `login` is an email address or a phone number; the server works out which.
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: login.trim(), password }),
      });

      if (res.ok) {
        const data: { token: string; user: UserAccount } = await res.json();
        setIsLoading(false);
        saveUserAndRedirect(data.user, data.token);
        return;
      }

      // Backend returned an error
      const data = await res.json();
      setIsLoading(false);
      onError(data.error || 'Sign in failed.');
    } catch {
      // Network failure (offline or server down). Never sign anyone in without the server.
      setIsLoading(false);
      onError(t.offline);
    }
  };

  /** Create an account through the API. */
  const apiSignUp = async (
    payload: {
      fullName: string;
      /** Optional: many students have no email; it can be added later in Settings. */
      email?: string;
      phone: string;
      password: string;
      role: 'Student' | 'Applicant' | 'Instructor';
      programEnrolled?: string;
    },
    onError: (msg: string) => void,
  ) => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data: { token: string; user: UserAccount } = await res.json();
        setIsLoading(false);
        saveUserAndRedirect(data.user, data.token);
        return;
      }

      const data = await res.json();
      setIsLoading(false);
      onError(data.error || 'Registration failed.');
    } catch {
      // Network failure (offline or server down). Never create an account without the server.
      setIsLoading(false);
      onError(t.offline);
    }
  };

  /**
   * Demo buttons sign in for real with the seeded demo accounts (backend UserSeeder), so the
   * dashboard gets a token and features that save to the server (e.g. Programs) work.
   * If the server can't sign them in, fall back to the offline demo user (read-only for server data).
   */
  /**
   * Signs in with a seeded test account. Only when the server can't be reached at all does it
   * open the offline demo (sample data, nothing saved); a server error is shown instead, so a
   * broken backend is not hidden behind sample data.
   */
  const handleDemo = async (role: 'Admin' | 'Instructor' | 'Student', onError?: (msg: string) => void) => {
    setIsLoading(true);
    const { email, password } = DEMO_CREDENTIALS[role];
    let res: Response;
    try {
      res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      setIsLoading(false);
      saveUserAndRedirect(DEMO_USERS[role]); // server unreachable: offline demo
      return;
    }
    setIsLoading(false);
    if (res.ok) {
      const data: { token: string; user: UserAccount } = await res.json();
      saveUserAndRedirect(data.user, data.token);
      return;
    }
    const body = await res.json().catch(() => ({}));
    onError?.(
      res.status >= 500
        ? 'The server could not sign you in. Its database may be unavailable; check the backend.'
        : body.error || `Sign-in failed (${res.status}).`,
    );
  };

  // Translation table
  const t = {
    email:      currentLang === 'en' ? 'Email Address'    : currentLang === 'am' ? 'ኢሜይል አድራሻ'       : 'Teessoo Imeelii',
    login:      currentLang === 'en' ? 'Phone Number or Email' : currentLang === 'am' ? 'ስልክ ቁጥር ወይም ኢሜይል' : 'Lakkoofsa Bilbilaa ykn Imeelii',
    loginHint:  currentLang === 'en' ? '0911 234 567 or you@mail.com' : currentLang === 'am' ? '0911 234 567 ወይም you@mail.com' : '0911 234 567 ykn you@mail.com',
    phoneHint:  currentLang === 'en' ? 'You will sign in with this number. You can add an email later in Settings.'
              : currentLang === 'am' ? 'በዚህ ቁጥር ይገባሉ። ኢሜይል በኋላ በቅንብሮች ውስጥ ማከል ይችላሉ።'
              : "Lakkoofsa kanaan seentu. Imeelii booda Qindaa'ina keessatti dabaluu dandeessu.",
    badPhone:   currentLang === 'en' ? 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).' : currentLang === 'am' ? 'እባክዎ ትክክለኛ ስልክ ቁጥር ያስገቡ።' : 'Maaloo lakkoofsa bilbilaa sirrii galchaa.',
    phone:      currentLang === 'en' ? 'Phone Number'     : currentLang === 'am' ? 'ስልክ ቁጥር'          : 'Lakkoofsa Bilbilaa',
    password:   currentLang === 'en' ? 'Password'         : currentLang === 'am' ? 'የይለፍ ቃል'          : 'Jecha Darbiinsaa',
    confirm:    currentLang === 'en' ? 'Confirm Password' : currentLang === 'am' ? 'የይለፍ ቃል ያረጋግጡ'  : 'Mirkaneessaa',
    fullName:   currentLang === 'en' ? 'Full Name'        : currentLang === 'am' ? 'ሙሉ ስም'            : 'Maqaa Guutuu',
    role:       currentLang === 'en' ? 'Account Role'     : currentLang === 'am' ? 'የአካውንት አይነት'     : 'Gosa Akkaawuntii',
    program:    currentLang === 'en' ? 'Enrolled Program' : currentLang === 'am' ? 'የተመዘገቡበት ኮርስ'   : "Prograammi Galmaa'an",
    signInBtn:  currentLang === 'en' ? 'Sign In'          : currentLang === 'am' ? 'ወደ አካውንት ይግቡ'    : 'Seenaa',
    signUpBtn:  currentLang === 'en' ? 'Create Account'   : currentLang === 'am' ? 'ምዝገባውን ያጠናቅቁ'   : 'Galmee Xumuraa',
    noAcct:     currentLang === 'en' ? "Don't have an account?" : currentLang === 'am' ? 'አካውንት የለዎትም?' : "Akkaawuntii hin qabdan?",
    haveAcct:   currentLang === 'en' ? 'Already have an account?' : currentLang === 'am' ? 'አካውንት አለዎት?' : 'Akkaawuntii qabduu?',
    goSignUp:   currentLang === 'en' ? 'Create Account'   : currentLang === 'am' ? 'ተመዝገብ'            : "Galmaa'aa",
    goSignIn:   currentLang === 'en' ? 'Sign In'          : currentLang === 'am' ? 'ይግቡ'               : 'Seenaa',
    fillAll:    currentLang === 'en' ? 'Please fill in all required fields.' : currentLang === 'am' ? 'እባክዎን ሁሉንም መስኮች ይሙሉ' : 'Dirreewwan hunda guutaa.',
    pwMismatch: currentLang === 'en' ? 'Passwords do not match.' : currentLang === 'am' ? 'የይለፍ ቃሎች አይመሳሰሉም' : 'Jechoonni wal hin simanu.',
    created:    currentLang === 'en' ? 'Account created! Redirecting…' : currentLang === 'am' ? 'አካውንትዎ ተፈጥሯል!' : 'Akkaawuntiin uumame!',
    forgot:     currentLang === 'en' ? 'Forgot Password?' : currentLang === 'am' ? 'የይለፍ ቃልዎን ረሱ?'  : 'Jecha Darbiinsaa Irranfatte?',
    remember:   currentLang === 'en' ? 'Remember me'      : currentLang === 'am' ? 'አስታውሰኝ'           : 'Na yaadadhu',
    backHome:   currentLang === 'en' ? 'Back to Home'     : currentLang === 'am' ? 'ወደ ዋና ገፅ'         : "Fuula Duraatti Deebi'aa",
    demo:       currentLang === 'en' ? 'Quick demo login' : currentLang === 'am' ? 'የማሳያ መግቢያ'       : 'Seensa Demo',
    offline:    currentLang === 'en' ? "Can't reach the server. Check your internet connection and try again."
              : currentLang === 'am' ? 'ከአገልጋዩ ጋር መገናኘት አልተቻለም። የኢንተርኔት ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።'
              : "Sarvarii waliin walqunnamuun hin danda'amne. Walqunnamtii interneetii keessanii mirkaneessaatii irra deebi'aa yaalaa.",
  };

  return { currentLang, isLoading, setIsLoading, t, saveUserAndRedirect, handleDemo, apiSignIn, apiSignUp };
}
