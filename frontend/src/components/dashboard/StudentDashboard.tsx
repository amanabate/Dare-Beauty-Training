import React, { useEffect, useState } from 'react';
import { hasServerSession, request } from '../../data/admissionsApi';
import { StudentQrCheckIn } from '../attendance/StudentQrCheckIn';
import { motion, AnimatePresence } from 'motion/react';
import {
  GraduationCap,
  User,
  BookOpen,
  CalendarCheck,
  Award,
  CreditCard,
  HelpCircle,
  X,
  Plus,
  CheckCircle2,
  Clock,
  Download,
  Printer,
  QrCode,
  Upload,
  Phone,
  Mail,
  MapPin,
  FileText,
  ChevronRight,
  ShieldCheck,
  Sun,
  Moon,
  Globe,
  Edit,
  Lock,
  MessageSquare,
  AlertCircle,
  TrendingUp,
  Check,
  Star,
  Layers,
  ArrowUpRight,
  LogOut,
  Settings,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Language, ThemeMode, UserAccount } from '../../types';
import { AttendanceHeatmap } from './AttendanceHeatmap';
import { StatCard } from './StatCard';
import { SidebarProfile } from './SidebarProfile';
import { AccountSettingsCard } from './AccountSettingsCard';
import { DetailBody, DetailHeader, DetailImage, DetailPanel, DetailSection, DetailText, rowProps, rowTitleClass } from './DetailPanel';
import { DashboardLangDropdown } from './DashboardLangDropdown';
import { StudentFeesTab } from './StudentFeesTab';
import { MobileTabBar, SidebarBackdrop, sidebarClasses, useMobileSidebar } from './MobileSidebar';
import { INITIAL_ASSESSMENTS, PracticalAssessment, scoreToCompetency, avgScore } from './InstructorDashboard';
import { listMyAssessments } from '../../data/assessmentsApi';

/**
 * The signed-in student's assessments, as their instructors recorded them on the server
 * (refreshed when the page is opened and when the app comes back to the screen). Without a
 * server session (the demo), the sample results.
 */
function useMyAssessments(studentId: string, active: boolean) {
  const [live] = useState(() => hasServerSession());
  const [rows, setRows] = useState<PracticalAssessment[] | null>(() => (live ? null : INITIAL_ASSESSMENTS.filter(a => a.studentId === studentId)));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!live) { setRows(INITIAL_ASSESSMENTS.filter(a => a.studentId === studentId)); return; }
    if (!active) return;
    let cancelled = false;
    const load = () => listMyAssessments()
      .then(res => {
        if (cancelled) return;
        setRows(res.data.map(a => ({ id: a.id, studentId: a.studentId, unit: a.unit, date: a.date, score: a.score, maxScore: a.maxScore, notes: a.notes, gradedBy: a.gradedBy })));
        setError('');
      })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load your assessments.'); });
    void load();
    const onFocus = () => { void load(); };
    window.addEventListener('focus', onFocus);
    return () => { cancelled = true; window.removeEventListener('focus', onFocus); };
  }, [live, active, studentId]);

  return { rows, error };
}
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line
} from 'recharts';

interface StudentDashboardProps {
  currentLang: Language;
  onChangeLang: (lang: Language) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  currentUser?: UserAccount | null;
  onLogout?: () => void;
}

type StudentTab =
  | 'overview'
  | 'program'
  | 'attendance'
  | 'assessments'
  | 'payments'
  | 'settings';

// Sample student, shown only on the offline demo sign-in for this same student.
const DEMO_STUDENT = {
  id: 'REG-2026-005',
  fullName: 'Bethlehem Worku',
  amharicName: 'ቤተልሔም ወርቁ',
  photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
  program: 'Hair Dressing & Styling',
  amharicProgram: 'የፀጉር አሰራር እና ስታይሊንግ',
  duration: '6 Months (Advanced Diploma)',
  status: 'Active Enrolled',
  regDate: 'January 10, 2026',
  shift: 'Morning Shift (8:30 AM - 12:30 PM)',
  instructor: 'Selamawit Abera (Senior Hair Artistry Master)',
  instructorPhone: '+251 91 123 4567',
  phone: '+251 91 567 8901',
  email: 'bethlehem.worku@gmail.com',
  address: 'Bole Sub-city, Woreda 03, Addis Ababa',
  emergencyContact: 'Worku Tadesse (Father) - +251 91 100 2233',
  overallAttendance: 96,
  totalUnitsCompleted: 10,
  totalUnitsCount: 12,
  gpa: '3.9 / 4.0',
  competencyStatus: 'Highly Competent',
  balance: '0 ETB',
  paidTotal: '12,000 ETB'
};

const WEEKLY_SCHEDULE = [
  { day: 'Monday', time: '8:30 AM - 10:30 AM', module: 'Hair Chemical Processing & Color Theory', room: 'Lab Studio A' },
  { day: 'Tuesday', time: '8:30 AM - 12:30 PM', module: 'Practical Hair Cutting & Salon Models Practice', room: 'Practice Salon B' },
  { day: 'Wednesday', time: '8:30 AM - 10:30 AM', module: 'Sanitation, Hygiene & Client Consultation', room: 'Theory Hall 1' },
  { day: 'Thursday', time: '8:30 AM - 12:30 PM', module: 'Advanced Weaving & Braiding Techniques', room: 'Lab Studio A' },
  { day: 'Friday', time: '9:00 AM - 12:00 PM', module: 'Live Client Assessment & Practical Skills Evaluation', room: 'Main Studio Floor' }
];

const MODULES_LIST = [
  { id: 'MOD-101', name: 'Workplace Safety, Hygiene & Sanitation', hours: '40 Hours', status: 'Completed', score: '98%', grade: 'Highly Competent' },
  { id: 'MOD-102', name: 'Hair Science, Scalp Health & Diagnosis', hours: '30 Hours', status: 'Completed', score: '95%', grade: 'Highly Competent' },
  { id: 'MOD-103', name: 'Precision Hair Cutting & Layering', hours: '60 Hours', status: 'Completed', score: '92%', grade: 'Competent' },
  { id: 'MOD-104', name: 'Chemical Processing, Bleaching & Dyeing', hours: '70 Hours', status: 'Completed', score: '96%', grade: 'Highly Competent' },
  { id: 'MOD-105', name: 'Ethiopian Traditional & Modern Braiding', hours: '50 Hours', status: 'Completed', score: '100%', grade: 'Highly Competent' },
  { id: 'MOD-106', name: 'Bridal Hair Styling & Updos', hours: '45 Hours', status: 'In Progress', score: '90%', grade: 'Competent' },
  { id: 'MOD-107', name: 'Salon Management & Client Ethics', hours: '25 Hours', status: 'Upcoming', score: 'Pending', grade: 'Scheduled' }
];

const ATTENDANCE_HISTORY = [
  { month: 'Jan', rate: 98, practical: 100, theory: 96 },
  { month: 'Feb', rate: 95, practical: 96, theory: 94 },
  { month: 'Mar', rate: 94, practical: 95, theory: 93 },
  { month: 'Apr', rate: 97, practical: 98, theory: 96 },
  { month: 'May', rate: 96, practical: 97, theory: 95 },
  { month: 'Jun', rate: 98, practical: 100, theory: 96 },
  { month: 'Jul', rate: 95, practical: 96, theory: 94 }
];

type StudentProfile = typeof DEMO_STUDENT;

/** GET /api/student/me */
interface MyStudentRecord {
  id: string;
  name: string;
  course: string;
  duration: string | null;
  status: string;
  phone: string | null;
  email: string | null;
  attendance: number | null;
  feeStatus: string | null;
  balance: number;
  competency: string | null;
  regDate: string | null;
  program: { id: string; name: string; amharicName: string | null; duration: string } | null;
  instructorName: string | null;
  instructorPhone: string | null;
  shift: 'morning' | 'afternoon' | 'weekend' | null;
  hasPhoto?: boolean;
}

/** Photos a student may upload (the same rules as the server). */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX_BYTES = 3 * 1024 * 1024;

/**
 * The student's own photo from the server (the same photo that is printed on their ID card),
 * as an object URL; null when they have none. `reload` fetches it again after an upload.
 */
function useMyPhoto(enabled: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  const reload = React.useCallback(async () => {
    let token: string | null = null;
    try { token = localStorage.getItem('dare_auth_token'); } catch { /* ignore */ }
    if (!token) return;
    try {
      const res = await fetch('/api/student/photo', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const next = res.ok ? URL.createObjectURL(await res.blob()) : null;
      setUrl(prev => { if (prev) URL.revokeObjectURL(prev); return next; });
    } catch { /* offline: keep what is shown */ }
  }, []);
  useEffect(() => { if (enabled) void reload(); }, [enabled, reload]);
  return { url, reload, clear: () => setUrl(prev => { if (prev) URL.revokeObjectURL(prev); return null; }) };
}

const SHIFT_LABEL: Record<string, string> = {
  morning: 'Morning Shift (8:30 AM - 12:30 PM)',
  afternoon: 'Afternoon Shift (1:30 PM - 5:30 PM)',
  weekend: 'Weekend Shift',
};

/** A plain initials picture, so nobody is shown with someone else's photo. */
const initialsAvatar = (name: string) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="100%" height="100%" fill="#C9A24B"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Georgia,serif" font-size="64" font-weight="700" fill="#111">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const birrText = (n: number) => `${Math.round(n).toLocaleString('en-US')} ETB`;

/** The signed-in student's own details: the account first, then their student record from the server. */
function useMyStudentProfile(currentUser: UserAccount | null | undefined): { student: StudentProfile; error: string; feeStatus: string | null; hasPhoto: boolean } {
  const name = currentUser?.fullName?.trim() || '';
  const fromAccount: StudentProfile = {
    ...DEMO_STUDENT,
    id: '—',
    fullName: name || 'Student',
    amharicName: '',
    photo: currentUser?.avatarUrl || initialsAvatar(name || 'Student'),
    program: currentUser?.programEnrolled || '—',
    amharicProgram: '',
    duration: '—',
    status: 'Active',
    regDate: currentUser?.joinedDate || '—',
    shift: '—',
    instructor: '—',
    instructorPhone: '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    address: '',
    emergencyContact: '',
    overallAttendance: 0,
    competencyStatus: '—',
    balance: '—',
    paidTotal: '—',
  };
  const live = hasServerSession();
  const isDemoStudent = !live && (!name || name === DEMO_STUDENT.fullName);
  const [record, setRecord] = useState<MyStudentRecord | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    request<{ data: MyStudentRecord }>('/api/student/me')
      .then(r => { if (!cancelled) { setRecord(r.data); setError(''); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load your student record.'); });
    return () => { cancelled = true; };
  }, [live, currentUser?.id]);

  if (isDemoStudent) return { student: DEMO_STUDENT, error: '', feeStatus: 'Paid', hasPhoto: false };
  if (!record) return { student: fromAccount, error, feeStatus: null, hasPhoto: false };

  return {
    error: '',
    hasPhoto: !!record.hasPhoto,
    feeStatus: record.feeStatus,
    student: {
      ...fromAccount,
      id: record.id,
      fullName: record.name,
      photo: currentUser?.avatarUrl || initialsAvatar(record.name),
      program: record.program?.name ?? record.course,
      amharicProgram: record.program?.amharicName ?? '',
      duration: record.duration || record.program?.duration || '—',
      status: record.status,
      regDate: record.regDate
        ? new Date(`${record.regDate}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
        : '—',
      shift: record.shift ? SHIFT_LABEL[record.shift] ?? record.shift : 'Any shift',
      instructor: record.instructorName || 'Not assigned yet',
      instructorPhone: record.instructorPhone || '',
      phone: record.phone || fromAccount.phone,
      email: record.email || fromAccount.email,
      overallAttendance: record.attendance ?? 0,
      competencyStatus: record.competency || '—',
      balance: birrText(record.balance),
    },
  };
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  currentLang,
  onChangeLang,
  themeMode,
  onChangeTheme,
  currentUser,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<StudentTab>('overview');
  const sidebar = useMobileSidebar();
  // Who is signed in: their own student record (never a sample student's).
  const { student: STUDENT_DATA, error: profileError, feeStatus: currentFeeStatus, hasPhoto } = useMyStudentProfile(currentUser);
  // Signed in for real: the photo is saved on the server and is also the photo on the ID card.
  const [livePhoto] = useState(() => hasServerSession());
  const myPhoto = useMyPhoto(livePhoto && hasPhoto);
  const [uploadedPhoto, setProfilePhoto] = useState<string | null>(null);
  const profilePhoto = myPhoto.url ?? uploadedPhoto ?? STUDENT_DATA.photo;
  const [photoStatus, setPhotoStatus] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });

  const handlePhotoChosen = async (file: File | undefined) => {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) { setPhotoStatus({ busy: false, ok: false, message: 'Choose a photo in JPG, PNG or WebP format.' }); return; }
    if (file.size > PHOTO_MAX_BYTES) { setPhotoStatus({ busy: false, ok: false, message: 'The photo must be 3 MB or smaller.' }); return; }
    if (!livePhoto) { setProfilePhoto(URL.createObjectURL(file)); return; } // demo: only on this screen
    setPhotoStatus({ busy: true });
    try {
      const form = new FormData();
      form.append('photo', file);
      const res = await request<{ message: string }>('/api/student/photo', { method: 'POST', body: form });
      await myPhoto.reload();
      setPhotoStatus({ busy: false, ok: true, message: res.message });
    } catch (e) {
      const fields = (e as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {};
      setPhotoStatus({ busy: false, ok: false, message: Object.values(fields)[0]?.[0] ?? (e instanceof Error ? e.message : 'The photo could not be saved.') });
    }
  };

  const handlePhotoRemove = async () => {
    setPhotoStatus({ busy: true });
    try {
      await request('/api/student/photo', { method: 'DELETE' });
      myPhoto.clear();
      setPhotoStatus({ busy: false, ok: true, message: 'Photo removed. Your ID card shows your initials until you add a new one.' });
    } catch (e) {
      setPhotoStatus({ busy: false, ok: false, message: e instanceof Error ? e.message : 'The photo could not be removed.' });
    }
  };
  const [editPhone, setEditPhone] = useState(STUDENT_DATA.phone);
  const [editEmail, setEditEmail] = useState(STUDENT_DATA.email);
  // Fill the contact fields once the record arrives (unless the student already typed).
  useEffect(() => { setEditPhone(p => p || STUDENT_DATA.phone); }, [STUDENT_DATA.phone]);
  useEffect(() => { setEditEmail(e => e || STUDENT_DATA.email); }, [STUDENT_DATA.email]);
  // Row whose details are open in the right-side panel.
  const [detail, setDetail] = useState<{ kind: 'assessment'; id: string } | null>(null);
  const myAssessmentData = useMyAssessments(STUDENT_DATA.id, activeTab === 'assessments' || !!detail);
  const [inquiryText, setInquiryText] = useState('');
  const [inquirySent, setInquirySent] = useState(false);
  
  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState(false);

  // Language Dictionary
  const t = {
    title: currentLang === 'en' ? 'Student Portal' : currentLang === 'am' ? 'የተማሪ ፖርታል' : 'Portal Barattootaa',
    welcome: currentLang === 'en' ? 'Welcome back' : currentLang === 'am' ? 'እንኳን ደህና መጡ' : 'Baga nagaan dhufte',
    regNo: currentLang === 'en' ? 'Reg No:' : currentLang === 'am' ? 'መለያ ቁጥር:' : 'Lakkoofsa Galmee:',
    attendanceRate: currentLang === 'en' ? 'Attendance Rate' : currentLang === 'am' ? 'የትምህርት መገኘት' : 'Hirmaannaa',
    status: currentLang === 'en' ? 'Status' : currentLang === 'am' ? 'ሁኔታ' : 'Haala',
    program: currentLang === 'en' ? 'Training Program' : currentLang === 'am' ? 'የስልጠና ፕሮግራም' : 'Sagantaa Leenjii'
  };

  // Print Transcript Handler
  const handlePrintTranscript = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Official Transcript - ${STUDENT_DATA.fullName}</title>
          <style>
            body { font-family: 'Times New Roman', serif; padding: 40px; color: #111; line-height: 1.5; }
            .header { text-align: center; border-bottom: 3px double #D4AF37; padding-bottom: 15px; margin-bottom: 25px; }
            .institute { font-size: 22px; font-bold: bold; text-transform: uppercase; color: #111; letter-spacing: 1px; }
            .sub { font-size: 13px; font-family: sans-serif; color: #666; text-transform: uppercase; margin-top: 5px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-family: sans-serif; font-size: 12px; margin-bottom: 25px; border: 1px solid #ddd; padding: 15px; border-radius: 8px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; font-family: sans-serif; }
            th { background: #111; color: #D4AF37; padding: 10px; font-size: 11px; text-transform: uppercase; text-align: left; }
            td { padding: 10px; border-bottom: 1px solid #eee; font-size: 12px; }
            .footer { margin-top: 50px; display: flex; justify-content: space-between; font-family: sans-serif; font-size: 11px; }
            .seal { border-top: 1px solid #D4AF37; pt: 10px; text-align: center; color: #D4AF37; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="institute">Dare Women's & Men's Beauty Training Institute</div>
            <div class="sub">ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም</div>
            <div style="font-size: 16px; font-weight: bold; margin-top: 10px; color: #D4AF37;">OFFICIAL ACADEMIC TRANSCRIPT & PERFORMANCE REPORT</div>
          </div>

          <div class="grid">
            <div><strong>Student Name:</strong> ${STUDENT_DATA.fullName}</div>
            <div><strong>Registration ID:</strong> ${STUDENT_DATA.id}</div>
            <div><strong>Program:</strong> ${STUDENT_DATA.program}</div>
            <div><strong>Duration:</strong> ${STUDENT_DATA.duration}</div>
            <div><strong>Overall Attendance:</strong> ${STUDENT_DATA.overallAttendance}% (Good Standing)</div>
            <div><strong>Competency Status:</strong> ${STUDENT_DATA.competencyStatus}</div>
          </div>

          <table>
            <thead>
              <tr><th>Module Code</th><th>Training Unit Module</th><th>Hours</th><th>Practical Score</th><th>Result</th></tr>
            </thead>
            <tbody>
              ${MODULES_LIST.map(m => `
                <tr>
                  <td>${m.id}</td>
                  <td><strong>${m.name}</strong></td>
                  <td>${m.hours}</td>
                  <td>${m.score}</td>
                  <td><strong>${m.grade}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="footer" style="margin-top: 60px;">
            <div>
              <p>___________________________</p>
              <p>Registrar Head Signature</p>
            </div>
            <div class="seal">
              <p>OFFICIAL SEAL OF DARE INSTITUTE</p>
              <p>Addis Ababa, Ethiopia</p>
            </div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `;
    win.document.write(html);
    win.document.close();
  };

  // Certificate Print Handler
  const handlePrintCertificate = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Certificate - ${STUDENT_DATA.fullName}</title>
          <style>
            @page { size: landscape; margin: 0; }
            body { font-family: 'Georgia', serif; background: #fff; margin: 0; padding: 40px; color: #111; text-align: center; }
            .cert-box { border: 12px double #D4AF37; padding: 50px; position: relative; background: radial-gradient(circle, #ffffff 60%, #fffdf0 100%); min-height: 520px; }
            .header { font-size: 32px; font-bold: bold; text-transform: uppercase; letter-spacing: 2px; color: #111; }
            .amharic { font-size: 18px; color: #666; margin-top: 5px; }
            .award { font-size: 16px; text-transform: uppercase; letter-spacing: 3px; margin-top: 30px; color: #D4AF37; font-weight: bold; }
            .name { font-size: 38px; font-family: 'Times New Roman', serif; font-weight: bold; color: #111; margin: 20px 0; border-bottom: 2px solid #D4AF37; display: inline-block; padding: 0 30px; }
            .desc { font-size: 16px; max-width: 700px; margin: 0 auto; line-height: 1.6; color: #333; }
            .footer { margin-top: 50px; display: flex; justify-content: space-around; align-items: flex-end; }
            .sig { border-top: 1px solid #111; width: 200px; padding-top: 5px; font-size: 12px; text-transform: uppercase; font-family: sans-serif; }
            .qr { font-family: sans-serif; font-size: 10px; color: #777; border: 1px font-mono solid #ccc; padding: 8px; border-radius: 6px; }
          </style>
        </head>
        <body>
          <div class="cert-box">
            <div class="header">Dare Women's & Men's Beauty Training Institute</div>
            <div class="amharic">ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም</div>
            <div class="award">Official Vocational Qualification Certificate</div>
            
            <p style="margin-top: 25px; font-size: 14px; text-transform: uppercase; color: #555;">This is to certify that</p>
            <div class="name">${STUDENT_DATA.fullName}</div>
            
            <div class="desc">
              has successfully fulfilled all academic and practical lab requirements
              <br/><strong>${STUDENT_DATA.program}</strong>
              <br/>with a final grade evaluation of <strong>Pass with Distinction (${STUDENT_DATA.competencyStatus})</strong>.
            </div>

            <div class="footer">
              <div class="sig">Institute Director</div>
              <div class="qr">
                <div>VERIFICATION CODE: DARE-2026-CERT-005</div>
                <div>https://darebeauty.edu.et/verify/REG-2026-005</div>
              </div>
              <div class="sig">Lead Academic Trainer</div>
            </div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `;
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-base)]/95 backdrop-blur-md flex flex-col font-sans text-[var(--text-primary)] overflow-hidden">
      {/* Top Header Bar */}
      <header className="bg-[var(--bg-panel)] border-b border-gold/30 px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <img
              src="/images/dareLogo.jpeg"
              alt="Dare Institute Logo"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-gold/40 shadow-lg shrink-0"
            />
          <div className="min-w-0">
            <h1 className="hidden sm:flex text-base font-serif font-bold text-[var(--text-primary)] tracking-wide items-center gap-2 truncate">
              Dare Beauty Institute
              <span className="hidden md:inline px-2 py-0.5 rounded-full bg-gold/20 text-gold-ink font-mono text-[10px] font-bold uppercase border border-gold/30">
                {t.title}
              </span>
            </h1>
            <p className="hidden sm:block text-[11px] text-[var(--text-secondary)] truncate">
              ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም
            </p>
          </div>
        </div>

        {/* Top Controls & Theme Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-3 text-xs shrink-0">
          <DashboardLangDropdown currentLang={currentLang} onChangeLang={onChangeLang} />

          <button
            onClick={() => onChangeTheme(themeMode === 'light' ? 'dark' : 'light')}
            className="p-1.5 rounded-md bg-[var(--bg-glass)] hover:bg-hover text-[var(--text-secondary)] transition-all border border-[var(--border-default)]"
            title="Toggle Light/Dark Theme"
          >
            {themeMode === 'light' ? <Sun className="w-4 h-4 text-warning" /> : <Moon className="w-4 h-4 text-gold-ink" />}
          </button>

          <button
            onClick={onLogout}
            title="Sign Out"
            className="p-1.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger hover:text-danger transition-all border border-red-500/20"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Layout Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Navigation Sidebar */}
        <SidebarBackdrop open={sidebar.open} onClose={sidebar.close} />
        <MobileTabBar
          items={[
            { id: 'overview', label: 'Overview', icon: <GraduationCap /> },
            { id: 'program', label: 'Program', icon: <BookOpen /> },
            { id: 'attendance', label: 'Attendance', icon: <CalendarCheck /> },
            { id: 'payments', label: 'Fees', icon: <CreditCard /> },
          ]}
          active={activeTab}
          onSelect={setActiveTab}
          moreOpen={sidebar.open}
          onMore={sidebar.toggle}
        />
        <aside className={sidebarClasses(sidebar.open)} onClick={sidebar.closeOnNavigate}>
          <div className="space-y-1">
            <div className="px-3 py-1 text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest font-bold">
              Main
            </div>

            <button
              onClick={() => setActiveTab('overview')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'overview'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('program')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'program'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Program</span>
            </button>

            <button
              onClick={() => setActiveTab('attendance')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'attendance'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <CalendarCheck className="w-4 h-4" />
              <span>Attendance</span>
              <span className="ml-auto font-mono text-[10px] bg-emerald-500/20 text-success px-1.5 py-0.5 rounded-full font-bold">
                {STUDENT_DATA.overallAttendance}%
              </span>
            </button>

            <button
              onClick={() => setActiveTab('assessments')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'assessments'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>Assessments</span>
            </button>

            <button
              onClick={() => setActiveTab('payments')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'payments'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Fees</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'settings'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
          </div>

          {/* Signed-in account + sign out */}
          <SidebarProfile
            name={STUDENT_DATA.fullName}
            role="Student"
            photo={profilePhoto}
            active={activeTab === 'settings'}
            onOpenSettings={() => setActiveTab('settings')}
            onSignOut={onLogout}
          />
        </aside>

        {/* Right Main Content Pane */}
        <main className="flex-1 min-w-0 bg-[var(--bg-sidebar)] text-[var(--text-primary)] overflow-y-auto overflow-x-hidden p-3 sm:p-6 pb-24 sm:pb-24">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {profileError && (
                <div role="alert" className="p-3 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-warning">
                  {profileError}
                </div>
              )}
              {/* Welcome Card */}
              <div className="p-4 sm:p-6 rounded-lg bg-gradient-to-r from-[var(--bg-base)] via-[var(--bg-panel)] to-[var(--bg-base)] border border-gold/40 relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 sm:gap-5 text-center sm:text-left w-full md:w-auto">
                  <img
                    src={profilePhoto}
                    alt={STUDENT_DATA.fullName}
                    className="w-20 h-20 rounded-md object-cover border-2 border-gold shadow-xl shrink-0"
                  />
                  <div>
                    <div className="inline-flex items-center space-x-2 text-gold-ink text-xs font-mono font-bold uppercase tracking-widest mb-1">
                      <span>{t.welcome}, {STUDENT_DATA.fullName}</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-serif font-bold text-[var(--text-primary)]">
                      {STUDENT_DATA.program}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
                      <span className="whitespace-nowrap">{t.regNo} <strong className="text-[var(--text-primary)] font-mono">{STUDENT_DATA.id}</strong></span>
                      <span>•</span>
                      <span>{STUDENT_DATA.duration}</span>
                      <span>•</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-success text-[10px] font-bold">
                        {STUDENT_DATA.status}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Course Completion Progress Bar */}
                <div className="w-full md:w-64 bg-inset p-4 rounded-md border border-[var(--border-default)] shrink-0">
                  <div className="flex justify-between text-xs mb-1 font-mono">
                    <span className="text-[var(--text-secondary)]">Syllabus Completion</span>
                    <span className="text-gold-ink font-bold">83%</span>
                  </div>
                  <div className="w-full bg-hover h-2 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-gold to-gold h-full w-[83%]" />
                  </div>
                  <p className="text-[10px] text-[var(--text-secondary)] mt-2 text-right">
                    10 of 12 Practical Modules Finished
                  </p>
                </div>
              </div>

              {/* Core Metric Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Attendance" value={`${STUDENT_DATA.overallAttendance}%`} icon={<CalendarCheck />} tone="success" hint={STUDENT_DATA.overallAttendance >= 90 ? 'Excellent record' : STUDENT_DATA.overallAttendance >= 75 ? 'Good standing' : 'Keep attending'} />
                <StatCard label="Average Grade" value="96%" icon={<Award />} tone="gold" hint="Highly competent" />
                <StatCard label="Fees" value={STUDENT_DATA === DEMO_STUDENT ? 'Paid' : (currentFeeStatus ?? '—')} textValue icon={<CreditCard />} tone={currentFeeStatus === 'Paid' || STUDENT_DATA === DEMO_STUDENT ? 'success' : 'warning'} hint={STUDENT_DATA === DEMO_STUDENT ? '12,000 ETB settled' : STUDENT_DATA.balance === '—' ? '' : `${STUDENT_DATA.balance} outstanding`} hintTone="neutral" />
                <StatCard label="Instructor" value={STUDENT_DATA.instructor} textValue icon={<User />} tone="info" hint={STUDENT_DATA.instructorPhone} hintTone="gold" />
              </div>

              {/* Weekly Schedule */}
              <div className="grid grid-cols-1 gap-6">
                {/* Upcoming Weekly Schedule */}
                <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center justify-between">
                    <span>Weekly Class & Lab Schedule</span>
                    <button onClick={() => setActiveTab('program')} className="text-xs text-gold-ink hover:underline">View Full Details</button>
                  </h3>

                  <div className="space-y-2.5">
                    {WEEKLY_SCHEDULE.map((item, i) => (
                      <div key={i} className="p-3.5 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-gold-ink">{item.day} • {item.time}</div>
                          <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">{item.module}</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-[var(--bg-glass)] text-[var(--text-secondary)] font-mono text-[10px] shrink-0">
                          {item.room}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SETTINGS */}
          {activeTab === 'settings' && (
            <div className="max-w-4xl mx-auto space-y-6">
              {/* Phone + email used to sign in (saved to the server) */}
              <AccountSettingsCard />

              {/* Profile Settings Card */}
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-6">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-4">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
                      <User className="w-5 h-5 text-gold-ink" />
                      Profile Settings
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">Update your personal information and contact details</p>
                  </div>
                </div>

                {/* Avatar change */}
                <div className="flex items-center space-x-5">
                  <img src={profilePhoto} alt="Student Avatar" className="w-20 h-20 rounded-md object-cover border-2 border-gold" />
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className={`cursor-pointer inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 transition-all ${photoStatus.busy ? 'opacity-60 pointer-events-none' : ''}`}>
                        <Upload className="w-3.5 h-3.5" />
                        <span>{photoStatus.busy ? 'Saving…' : 'Upload New Photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={photoStatus.busy}
                          onChange={(e) => {
                            void handlePhotoChosen(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {livePhoto && myPhoto.url && !photoStatus.busy && (
                        <button type="button" onClick={() => void handlePhotoRemove()} className="px-3 py-2 rounded-md text-xs font-semibold text-danger hover:bg-red-500/10">
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      JPG, PNG or WebP, up to 3 MB. {livePhoto ? 'This photo is also printed on your student ID card: use a clear, front-facing photo of your face.' : ''}
                    </p>
                    {photoStatus.message && (
                      <p role="status" className={`text-[11px] font-semibold ${photoStatus.ok ? 'text-success' : 'text-danger'}`}>{photoStatus.message}</p>
                    )}
                  </div>
                </div>

                {/* Form fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Full Name (English)</label>
                    <input type="text" readOnly value={STUDENT_DATA.fullName} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Full Name (Amharic)</label>
                    <input type="text" readOnly value={STUDENT_DATA.amharicName} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] font-serif cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Phone Number</label>
                    <input type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Email Address</label>
                    <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Residential Address</label>
                    <input type="text" readOnly value={STUDENT_DATA.address} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Emergency Contact Person</label>
                    <input type="text" readOnly value={STUDENT_DATA.emergencyContact} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--border-default)] flex justify-end">
                  <button 
                    onClick={() => {
                      alert('Profile contact info saved successfully!');
                    }} 
                    className="px-5 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 transition-all flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Save Profile Updates
                  </button>
                </div>
              </div>

              {/* Change Password Card */}
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-6">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-4">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
                      <Lock className="w-5 h-5 text-gold-ink" />
                      Change Password
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">Update your account password for security</p>
                  </div>
                </div>

                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newPassword !== confirmPassword) {
                      alert('New passwords do not match!');
                      return;
                    }
                    if (newPassword.length < 6) {
                      alert('Password must be at least 6 characters long');
                      return;
                    }
                    // Simulate password change
                    setPasswordChangeSuccess(true);
                    setTimeout(() => {
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setPasswordChangeSuccess(false);
                      alert('Password changed successfully!');
                    }, 1500);
                  }}
                  className="space-y-5"
                >
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold mb-2 block">
                      Current Password <span className="text-danger">*</span>
                    </label>
                    <input 
                      type="password" 
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter your current password"
                      className="w-full p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all" 
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold mb-2 block">
                        New Password <span className="text-danger">*</span>
                      </label>
                      <input 
                        type="password" 
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all" 
                      />
                    </div>
                    <div>
                      <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold mb-2 block">
                        Confirm New Password <span className="text-danger">*</span>
                      </label>
                      <input 
                        type="password" 
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm new password"
                        className="w-full p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all" 
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-md bg-blue-500/10 border border-blue-500/30">
                    <div className="flex items-start space-x-2">
                      <AlertCircle className="w-4 h-4 text-info shrink-0 mt-0.5" />
                      <div className="text-xs text-info">
                        <strong>Password Requirements:</strong> Minimum 6 characters. Include a mix of letters, numbers, and symbols for better security.
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[var(--border-default)] flex justify-end gap-3">
                    <button 
                      type="button"
                      onClick={() => {
                        setCurrentPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                      }}
                      className="px-5 py-2.5 rounded-md bg-[var(--bg-glass)] border border-[var(--border-default)] text-[var(--text-secondary)] font-bold text-xs hover:bg-hover transition-all"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      disabled={passwordChangeSuccess}
                      className="px-5 py-2.5 rounded-md bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {passwordChangeSuccess ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 animate-pulse" />
                          Updating...
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Change Password
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: PROGRAM */}
          {activeTab === 'program' && (
            <div className="space-y-6">
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-default)] pb-4">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">{STUDENT_DATA.program}</h2>
                    <p className="text-xs text-[var(--text-secondary)]">{STUDENT_DATA.duration} • Enrolled on {STUDENT_DATA.regDate}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-gold/20 text-gold-ink font-mono text-xs font-bold">
                    Shift: {STUDENT_DATA.shift}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-[var(--text-primary)] pt-2">Syllabus Training Units / Practical Modules</h3>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {MODULES_LIST.map((m) => (
                    <div key={m.id} className="py-3 flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-3">
                        <CheckCircle2 className={`w-4 h-4 ${m.status === 'Completed' ? 'text-success' : 'text-[var(--text-muted)]'}`} />
                        <div>
                          <div className="font-bold text-[var(--text-primary)]">{m.name}</div>
                          <div className="text-[10px] text-[var(--text-secondary)] font-mono">{m.id} • {m.hours}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-bold text-gold-ink">{m.score}</span>
                        <div className="text-[10px] text-[var(--text-secondary)]">{m.grade}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ATTENDANCE */}
          {activeTab === 'attendance' && (
            <div className="space-y-6">
              {/* Check in by scanning the institute's QR code (GPS-verified) */}
              {hasServerSession() && <StudentQrCheckIn />}
              {/* GitHub-Style Attendance Heatmap Component */}
              <AttendanceHeatmap
                currentLang={currentLang}
                themeMode={themeMode}
                selectedStudentId={currentUser?.fullName?.includes('Helen') ? 'ST-2026-012' : currentUser?.fullName?.includes('Eyerus') ? 'ST-2026-034' : currentUser?.fullName?.includes('Dawit') ? 'ST-2026-089' : 'ST-2026-005'}
                isEmbedded={true}
                role="student"
              />
            </div>
          )}

          {/* TAB 5: MY ASSESSMENTS */}
          {activeTab === 'assessments' && (() => {
            // This student's assessments, as their instructors recorded them.
            const myAssessments = [...(myAssessmentData.rows ?? [])]
              .sort((a, b) => b.date.localeCompare(a.date));
            const avg = myAssessments.length ? avgScore(myAssessments) : 0;
            const comp = scoreToCompetency(avg);

            return (
              <div className="space-y-6">

                {/* ── Overall Performance Summary ── */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {([
                    { emoji: '🥇', label: 'Highly Competent', range: '90% – 100%', active: comp === 'Highly Competent' },
                    { emoji: '🥈', label: 'Competent',        range: '75% – 89%',  active: comp === 'Competent' },
                    { emoji: '🥉', label: 'Developing',       range: 'Below 75%',  active: comp === 'Developing Competence' },
                  ] as const).map(c => (
                    <div key={c.label} className={`p-4 rounded-md border text-center transition-all ${
                      c.active
                        ? 'border-gold/50 bg-gold/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-glass)] opacity-50'
                    }`}>
                      <div className="text-2xl mb-1">{c.emoji}</div>
                      <div className={`text-xs font-bold ${c.active ? 'text-gold-ink' : 'text-[var(--text-secondary)]'}`}>{c.label}</div>
                      <p className="text-[10px] text-[var(--text-muted)] mt-1">{c.range}</p>
                    </div>
                  ))}
                </div>

                {/* ── Assessment Results Table ── */}
                <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">My Practical Assessment Results</h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        View scores recorded by your instructor for practical training sessions.
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-2xl font-mono font-bold ${avg >= 90 ? 'text-success' : avg >= 75 ? 'text-gold-ink' : 'text-danger'}`}>
                        {myAssessments.length ? avg : '—'}%
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono">Average · {myAssessments.length} assessments</div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  {myAssessments.length > 0 && (
                    <div className="space-y-1">
                      <div className="w-full h-2 rounded-full bg-[var(--bg-glass)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${avg >= 90 ? 'bg-emerald-400' : avg >= 75 ? 'bg-gold' : 'bg-red-400'}`}
                          style={{ width: `${avg}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)]">
                        <span>0%</span>
                        <span className="text-warning">75% required</span>
                        <span>100%</span>
                      </div>
                    </div>
                  )}

                  {myAssessments.length === 0 ? (
                    <div className="py-12 text-center">
                      <div className="text-3xl mb-2">📋</div>
                      {myAssessmentData.error ? (
                        <p className="text-sm text-danger">{myAssessmentData.error}</p>
                      ) : myAssessmentData.rows === null ? (
                        <p className="text-sm text-[var(--text-muted)]">Loading your assessments…</p>
                      ) : (
                        <>
                          <p className="text-sm text-[var(--text-muted)]">No assessments recorded yet.</p>
                          <p className="text-xs text-[var(--text-muted)] mt-1">Your instructor will add scores after each practical session.</p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)] font-mono text-[10px] uppercase">
                            <th className="py-2.5 px-3">Unit / Module</th>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3 text-center">Score</th>
                            <th className="py-2.5 px-3 text-center">Result</th>
                            <th className="py-2.5 px-3 hidden md:table-cell">Instructor Notes</th>
                            <th className="py-2.5 px-3 hidden sm:table-cell">Graded By</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {myAssessments.map(a => {
                            const pct = Math.round((a.score / a.maxScore) * 100);
                            const badgeClass =
                              pct >= 90 ? 'bg-emerald-500/10 text-success border-emerald-500/30' :
                              pct >= 75 ? 'bg-gold/10 text-gold-ink border-gold/30' :
                                          'bg-red-500/10 text-danger border-red-500/30';
                            const barColor = pct >= 90 ? 'bg-emerald-400' : pct >= 75 ? 'bg-gold' : 'bg-red-400';
                            const textColor = pct >= 90 ? 'text-success' : pct >= 75 ? 'text-gold-ink' : 'text-danger';
                            return (
                              <tr key={a.id} {...rowProps(() => setDetail({ kind: 'assessment', id: a.id }), { selected: detail?.kind === 'assessment' && detail.id === a.id, label: `${a.unit} assessment, view details` })}>
                                <td className="py-3 px-3 font-semibold text-[var(--text-primary)] max-w-[200px]">
                                  <div className="truncate"><span className={rowTitleClass}>{a.unit}</span></div>
                                </td>
                                <td className="py-3 px-3 font-mono text-[var(--text-secondary)] whitespace-nowrap">{a.date}</td>
                                <td className="py-3 px-3 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className={`font-mono font-bold text-sm ${textColor}`}>
                                      {a.score}<span className="text-[10px] text-[var(--text-muted)]">/{a.maxScore}</span>
                                    </span>
                                    <div className="w-14 h-1.5 rounded-full bg-[var(--bg-glass)] overflow-hidden">
                                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeClass}`}>
                                    {scoreToCompetency(pct)}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-[var(--text-muted)] hidden md:table-cell max-w-[220px]">
                                  <span className="italic text-[11px] line-clamp-2">{a.notes || '—'}</span>
                                </td>
                                <td className="py-3 px-3 text-[var(--text-secondary)] hidden sm:table-cell text-[11px] whitespace-nowrap">
                                  {a.gradedBy}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Information Footer */}
                  <div className="pt-4 border-t border-[var(--border-default)] text-xs text-[var(--text-secondary)]">
                    <p className="flex items-center gap-2">
                      <span className="text-warning">ℹ️</span>
                      <span>Assessment scores are read-only and recorded by your instructors after practical evaluations.</span>
                    </p>
                  </div>
                </div>

              </div>
            );
          })()}

          {/* TAB 8: FEES — monthly payments from the program's plan, a receipt per month */}
          {activeTab === 'payments' && <StudentFeesTab />}

        </main>
      </div>

      {/* ── Row details (right side) ─────────────────────────────────────────── */}
      {(() => {
        const close = () => setDetail(null);
        const as = detail?.kind === 'assessment' ? myAssessmentData.rows?.find(x => x.id === detail.id) : undefined;
        const pct = as ? Math.round((as.score / as.maxScore) * 100) : 0;
        const tone = pct >= 90 ? 'text-success' : pct >= 75 ? 'text-gold-ink' : 'text-danger';
        return (
          <>
            <DetailPanel open={!!as} onClose={close} label={as ? `${as.unit} assessment` : 'Assessment'}>
              {as && (
                <>
                  <DetailHeader icon={<Award />} eyebrow={as.date} title={as.unit} onClose={close} />
                  <DetailBody>
                    <div className="p-4 rounded-md bg-inset space-y-2">
                      <div className="flex items-end justify-between">
                        <div>
                          <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Your score</div>
                          <div className={`text-2xl font-mono font-bold mt-1 ${tone}`}>
                            {as.score}<span className="text-sm text-[var(--text-muted)]">/{as.maxScore}</span>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          pct >= 90 ? 'bg-emerald-500/10 text-success border-emerald-500/30'
                            : pct >= 75 ? 'bg-gold/10 text-gold-ink border-gold/30'
                            : 'bg-red-500/10 text-danger border-red-500/30'
                        }`}>
                          {scoreToCompetency(pct)}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-hover overflow-hidden">
                        <div className={`h-full rounded-full ${pct >= 90 ? 'bg-emerald-400' : pct >= 75 ? 'bg-gold' : 'bg-red-400'}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <DetailSection title="Details" rows={[
                      ['Date', as.date],
                      ['Graded by', as.gradedBy],
                    ]} />
                    <DetailSection title="Instructor notes"><DetailText>{as.notes || 'No notes from your instructor.'}</DetailText></DetailSection>
                  </DetailBody>
                </>
              )}
            </DetailPanel>

          </>
        );
      })()}

    </div>
  );
};
