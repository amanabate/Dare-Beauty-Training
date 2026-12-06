import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Language, UserAccount } from '@/types';
import { dashboardPathFor, savedSession } from '@/data/session';

/** Why an applicant could not sign in yet (the server refuses until the admin approves). */
export interface EnrollmentReview {
  status: 'under_review' | 'rejected' | 'not_enrolled';
  applicationId: string | null;
  message: string;
}

export function useAuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [currentLang, setCurrentLang] = useState<Language>('en');
  const [isLoading, setIsLoading] = useState(false);

  // Already signed in (the session is kept until logout): go straight to the dashboard.
  // Not when another page sent the person here to sign in (?redirect=…), e.g. to switch account.
  useEffect(() => {
    if (searchParams.get('redirect')) return;
    const dest = dashboardPathFor(savedSession()?.role);
    if (dest) navigate(dest, { replace: true });
  }, [navigate, searchParams]);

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
    // Only follow redirects inside this site (e.g. back to /attend?code=… after signing in).
    const redirect = searchParams.get('redirect');
    const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : null;
    const dest =
      safeRedirect ||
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
    onReview?: (review: EnrollmentReview) => void,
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
      const data = await res.json().catch(() => ({}));
      setIsLoading(false);
      // An applicant whose enrollment is not approved yet: show its status, not an error.
      if (res.status === 403 && data.enrollmentStatus && onReview) {
        onReview({ status: data.enrollmentStatus, applicationId: data.applicationId ?? null, message: data.error });
        return;
      }
      onError(data.error || 'Sign in failed.');
    } catch {
      // Network failure (offline or server down). Never sign anyone in without the server.
      setIsLoading(false);
      onError(t.offline);
    }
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
    noAcct:     currentLang === 'en' ? 'New student? Enrolling creates your account.' : currentLang === 'am' ? 'አዲስ ተማሪ? ሲመዘገቡ አካውንትዎ ይፈጠራል።' : "Barataa haaraa? Galmaa'uun akkaawuntii kee uuma.",
    haveAcct:   currentLang === 'en' ? 'Already have an account?' : currentLang === 'am' ? 'አካውንት አለዎት?' : 'Akkaawuntii qabduu?',
    goSignUp:   currentLang === 'en' ? 'Enroll Now'       : currentLang === 'am' ? 'አሁን ይመዝገቡ'       : "Amma Galmaa'aa",
    goSignIn:   currentLang === 'en' ? 'Sign In'          : currentLang === 'am' ? 'ይግቡ'               : 'Seenaa',
    fillAll:    currentLang === 'en' ? 'Please fill in all required fields.' : currentLang === 'am' ? 'እባክዎን ሁሉንም መስኮች ይሙሉ' : 'Dirreewwan hunda guutaa.',
    pwMismatch: currentLang === 'en' ? 'Passwords do not match.' : currentLang === 'am' ? 'የይለፍ ቃሎች አይመሳሰሉም' : 'Jechoonni wal hin simanu.',
    created:    currentLang === 'en' ? 'Account created! Redirecting…' : currentLang === 'am' ? 'አካውንትዎ ተፈጥሯል!' : 'Akkaawuntiin uumame!',
    forgot:     currentLang === 'en' ? 'Forgot Password?' : currentLang === 'am' ? 'የይለፍ ቃልዎን ረሱ?'  : 'Jecha Darbiinsaa Irranfatte?',
    remember:   currentLang === 'en' ? 'Remember me'      : currentLang === 'am' ? 'አስታውሰኝ'           : 'Na yaadadhu',
    backHome:   currentLang === 'en' ? 'Back to Home'     : currentLang === 'am' ? 'ወደ ዋና ገፅ'         : "Fuula Duraatti Deebi'aa",
    offline:    currentLang === 'en' ? "Can't reach the server. Check your internet connection and try again."
              : currentLang === 'am' ? 'ከአገልጋዩ ጋር መገናኘት አልተቻለም። የኢንተርኔት ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።'
              : "Sarvarii waliin walqunnamuun hin danda'amne. Walqunnamtii interneetii keessanii mirkaneessaatii irra deebi'aa yaalaa.",
  };

  return { currentLang, isLoading, setIsLoading, t, saveUserAndRedirect, apiSignIn };
}
