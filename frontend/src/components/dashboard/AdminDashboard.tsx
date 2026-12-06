import React, { useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Users,
  FileText,
  BookOpen,
  UserCheck,
  CalendarCheck,
  Award,
  CreditCard,
  Globe,
  UserCog,
  Settings,
  Bell,
  Lock,
  Search,
  Plus,
  Filter,
  CheckCircle,
  XCircle,
  Eye,
  ExternalLink,
  Edit,
  Trash2,
  Printer,
  Download,
  RefreshCw,
  Upload,
  Phone,
  MapPin,
  ChevronRight,
  ChevronDown,
  Check,
  X,
  FileSpreadsheet,
  Activity,
  Layers,
  AlertTriangle,
  TrendingUp,
  LogOut,
  Sun,
  Moon,
  Maximize2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  AlertOctagon,
  ArrowRight,
  Clock,
  CheckSquare,
  DollarSign,
  RotateCcw,
  IdCard,
  KeyRound
} from 'lucide-react';
import { Language, ThemeMode, UserAccount } from '../../types';
import { exportToCSV } from '../../utils/exportUtils';
import { isEthiopianPhone, sanitizePhoneInput, PHONE_ERROR, PHONE_PLACEHOLDER, PHONE_MAX_LENGTH } from '../../utils/phone';
import SavePdfButton from '../shared/SavePdfButton';
import {
  FinanceDashboard,
  InstructorPaymentArrangement,
  InstructorPaymentRecord,
  InstructorPaymentSchedule,
  StudentMonthlyPayment,
  IncomeEntry,
  ExpenseEntry,
  addMonths,
  calcFirstPaymentDue,
  monthLabel,
} from './FinanceDashboard';
import { AttendanceHeatmap } from './AttendanceHeatmap';
import { AdminQrAttendancePanel } from '../attendance/AdminQrAttendancePanel';
import { StatCard } from './StatCard';
import { SidebarProfile } from './SidebarProfile';
import { AccountSettingsCard } from './AccountSettingsCard';
import { FeesPanel } from './FeesPanel';
import { StudentIdCardsPanel } from './StudentIdCardsPanel';
import { InviteLinkDialog } from './InviteLinkDialog';
import {
  createInstructor, deleteInstructor, listInstructors, sendInstructorInvite, updateInstructor,
  type ApiInstructor, type InstructorAccount, type InviteLink,
} from '../../data/instructorsApi';
import { LayoutToggle, usePersistedLayout } from './LayoutToggle';
import { ProgramsPanel } from './ProgramsPanel';
import { ManagedProgram, useAdminPrograms, usePublicPrograms } from '../../data/programsStore';
import { NotificationCenter } from './NotificationCenter';
import { NotificationsPanel } from './NotificationsPanel';
import { pushNotification, useNotifications } from '../../data/notificationsStore';
import { Loader2 as LoaderIcon, AlertCircle as AlertIcon, UserPlus as UserPlusIcon } from 'lucide-react';
import {
  ApiApplication, ApiStudent, AdmissionsApiError, approveApplication, createStudent,
  deleteStudent, fetchReceiptUrl, formatBirr, hasServerSession, listApplications,
  listStudents, parseBirr, rejectApplication, reopenApplication,
} from '../../data/admissionsApi';
import { DashboardLangDropdown } from './DashboardLangDropdown';
import { MobileTabBar, SidebarBackdrop, sidebarClasses, useMobileSidebar } from './MobileSidebar';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

interface AdminDashboardProps {
  currentLang: Language;
  onChangeLang: (lang: Language) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  currentUser: UserAccount | null;
  onLogout?: () => void;
  onOpenSignIn?: () => void;
  onOpenInstructorDashboard?: () => void;
  onOpenStudentDashboard?: () => void;
}

/** Ethiopian mobile number input (09…, 07… or +251…), the same rule as enrollment and sign-in. */
function PhoneInput({ value, onChange, className, required }: { value: string; onChange: (v: string) => void; className: string; required?: boolean }) {
  const [touched, setTouched] = useState(false);
  const invalid = value.trim() !== '' && !isEthiopianPhone(value);
  const showError = invalid && (touched || value.replace(/\D/g, '').length >= 10);
  return (
    <>
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required={required}
        maxLength={PHONE_MAX_LENGTH}
        value={value}
        onChange={e => onChange(sanitizePhoneInput(e.target.value))}
        onBlur={() => setTouched(true)}
        placeholder={PHONE_PLACEHOLDER}
        aria-invalid={showError || undefined}
        className={`${className} ${showError ? '!border-red-500' : ''}`}
      />
      {showError && <p role="alert" className="mt-1 text-[10px] text-danger">{PHONE_ERROR}</p>}
    </>
  );
}

type InstructorRow = typeof INITIAL_INSTRUCTORS[0] & { account?: InstructorAccount };

function toAdminInstructor(i: ApiInstructor): InstructorRow {
  return {
    id: i.id,
    name: i.name,
    course: i.course,
    subjects: i.subjects.length ? i.subjects : [i.course],
    phone: i.phone ?? '',
    experience: i.experience ?? '—',
    rating: i.rating ?? 0,
    activeStudents: i.activeStudents ?? 0,
    status: i.status,
    account: i.account,
  };
}

/** Sign-in status of an instructor's account, shown next to their name. */
function AccountBadge({ account }: { account?: InstructorAccount }) {
  if (!account) return null;
  const [text, cls] = account === 'active'
    ? ['Can sign in', 'bg-emerald-500/10 text-success border-emerald-500/30']
    : account === 'invited'
    ? ['Link sent · no password yet', 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30']
    : ['No sign-in account', 'bg-hover text-[var(--text-muted)] border-[var(--border-default)]'];
  return <span className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-bold whitespace-nowrap ${cls}`}>{text}</span>;
}

// Operational Types
type AdminTab =
  | 'overview'
  | 'students'
  | 'admissions'
  | 'programs'
  | 'instructors'
  | 'attendance'
  | 'certificates'
  | 'fees'
  | 'settings'
  | 'notifications'
  | 'finance'
  | 'trash';

// Comprehensive Initial State Datasets
const INITIAL_STUDENTS = [
  { id: 'REG-2026-001', name: 'Abebe Kebede', gender: 'Male', course: 'Hair Dressing & Styling', duration: '3 Months', status: 'Active', phone: '+251 91 123 4567', email: 'abebe@gmail.com', attendance: 88, feeStatus: 'Pending', balance: '2,500 ETB', competency: 'Competent', regDate: '2026-05-10' },
  { id: 'REG-2026-002', name: 'Tigist Haile', gender: 'Female', course: 'Professional Makeup Artistry', duration: '3 Months', status: 'Active', phone: '+251 92 234 5678', email: 'tigist@gmail.com', attendance: 94, feeStatus: 'Pending', balance: '1,800 ETB', competency: 'Highly Competent', regDate: '2026-05-12' },
  { id: 'REG-2026-003', name: 'Chala Bekele', gender: 'Male', course: 'Barbering & Men\'s Grooming', duration: '3 Months', status: 'Active', phone: '+251 93 345 6789', email: 'chala@gmail.com', attendance: 68, feeStatus: 'Pending', balance: '3,000 ETB', competency: 'Developing Competence', regDate: '2026-05-15' },
  { id: 'REG-2026-004', name: 'Selam Alemu', gender: 'Female', course: 'Nail Technology & Nail Art', duration: '3 Months', status: 'Active', phone: '+251 94 456 7890', email: 'selam@gmail.com', attendance: 91, feeStatus: 'Pending', balance: '1,200 ETB', competency: 'Competent', regDate: '2026-05-18' },
  { id: 'REG-2026-005', name: 'Bethlehem Worku', gender: 'Female', course: 'Hair Dressing & Styling', duration: '6 Months', status: 'Graduated', phone: '+251 91 567 8901', email: 'bethlehem@gmail.com', attendance: 98, feeStatus: 'Paid', balance: '0 ETB', competency: 'Highly Competent', regDate: '2026-01-10' },
  { id: 'REG-2026-006', name: 'Kaleb Desta', gender: 'Male', course: 'Barbering & Men\'s Grooming', duration: '3 Months', status: 'Graduated', phone: '+251 92 678 9012', email: 'kaleb@gmail.com', attendance: 96, feeStatus: 'Paid', balance: '0 ETB', competency: 'Highly Competent', regDate: '2026-02-01' },
  { id: 'REG-2026-007', name: 'Hiwot Tsegaye', gender: 'Female', course: 'Professional Makeup Artistry', duration: '6 Months', status: 'Graduated', phone: '+251 93 789 0123', email: 'hiwot@gmail.com', attendance: 95, feeStatus: 'Paid', balance: '0 ETB', competency: 'Highly Competent', regDate: '2026-01-15' },
  { id: 'REG-2026-008', name: 'Dawit Tadesse', gender: 'Male', course: 'Barbering & Men\'s Grooming', duration: '3 Months', status: 'At Risk', phone: '+251 94 890 1234', email: 'dawit@gmail.com', attendance: 64, feeStatus: 'Paid', balance: '0 ETB', competency: 'Developing Competence', regDate: '2026-05-20' }
];

const INITIAL_APPLICATIONS = [
  { id: 'APP-8801', name: 'Hawi Girma', phone: '+251 95 111 2233', email: 'hawi@gmail.com', program: 'Hair Dressing & Styling', duration: '3 Months', shift: 'Morning', status: 'Pending Approval', paymentReceipt: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80', date: '2026-08-04' },
  { id: 'APP-8802', name: 'Birtukan Mamo', phone: '+251 96 222 3344', email: 'birtukan@gmail.com', program: 'Professional Makeup Artistry', duration: '6 Months', shift: 'Afternoon', status: 'Pending Approval', paymentReceipt: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80', date: '2026-08-03' },
  { id: 'APP-8803', name: 'Sileshi Bekele', phone: '+251 97 333 4455', email: 'sileshi@gmail.com', program: 'Barbering & Men\'s Grooming', duration: '3 Months', shift: 'Weekend', status: 'Approved', paymentReceipt: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80', date: '2026-08-01' }
];

type AdminStudent = typeof INITIAL_STUDENTS[number];
/** An application as the Admissions page shows it. `fromServer` ones are saved in the backend. */
type AdminApplication = typeof INITIAL_APPLICATIONS[number] & {
  paymentMethod?: string;
  rejectionReason?: string;
  hasReceipt?: boolean;
  studentId?: string | null;
  fromServer?: boolean;
};

const SHIFT_LABEL: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', weekend: 'Weekend' };

function toAdminApplication(a: ApiApplication): AdminApplication {
  return {
    id: a.id,
    name: a.fullName,
    phone: a.phone,
    email: a.email ?? '',
    program: a.program,
    duration: a.duration,
    shift: (a.preferredShift && SHIFT_LABEL[a.preferredShift]) || 'Any shift',
    status: a.status === 'Approved' ? 'Approved & Registered' : a.status,
    paymentReceipt: '', // private file, loaded when the panel opens
    date: a.date,
    paymentMethod: a.paymentMethod ?? undefined,
    rejectionReason: a.rejectionReason ?? undefined,
    hasReceipt: a.hasReceipt,
    studentId: a.studentId,
    fromServer: true,
  };
}

function toAdminStudent(s: ApiStudent): AdminStudent {
  return {
    id: s.id,
    name: s.name,
    gender: s.gender ?? 'Female',
    course: s.course,
    duration: s.duration,
    status: s.status,
    phone: s.phone ?? '',
    email: s.email ?? '',
    attendance: s.attendance,
    feeStatus: s.feeStatus,
    balance: formatBirr(s.balance),
    competency: s.competency ?? 'Not assessed',
    regDate: s.regDate,
  };
}

const SEEN_APPS_KEY = 'dare_seen_application_ids';

const INITIAL_INSTRUCTORS = [
  { id: 'INS-101', name: 'Selamawit Abera', course: 'Hair Dressing & Styling', subjects: ['Hair Dressing & Styling'], phone: '+251 91 777 8899', experience: '8 Years', rating: 4.9, activeStudents: 120, status: 'Active' },
  { id: 'INS-102', name: 'Tigist Haile', course: 'Barbering & Men\'s Grooming', subjects: ['Barbering & Men\'s Grooming'], phone: '+251 92 888 9900', experience: '6 Years', rating: 4.8, activeStudents: 95, status: 'Active' },
  { id: 'INS-103', name: 'Marta Assefa', course: 'Professional Makeup Artistry', subjects: ['Professional Makeup Artistry', 'Beauty Therapy & Skincare'], phone: '+251 93 999 0011', experience: '10 Years', rating: 5.0, activeStudents: 85, status: 'Active' },
  { id: 'INS-104', name: 'Frehiwot Zewde', course: 'Nail Technology & Nail Art', subjects: ['Nail Technology & Nail Art', 'Eyelash Extension & Lash Lift'], phone: '+251 94 000 1122', experience: '5 Years', rating: 4.7, activeStudents: 60, status: 'Active' }
];

const INITIAL_CERTIFICATES = [
  { certNo: 'DARE-2026-CERT-001', studentName: 'Bethlehem Worku', program: 'Hair Dressing & Styling', issueDate: '2026-07-30', grade: 'Pass with Distinction', status: 'Issued', verificationUrl: 'https://darebeauty.edu.et/verify/DARE-2026-CERT-001' },
  { certNo: 'DARE-2026-CERT-002', studentName: 'Kaleb Desta', program: 'Barbering & Men\'s Grooming', issueDate: '2026-07-30', grade: 'Pass with Merit', status: 'Issued', verificationUrl: 'https://darebeauty.edu.et/verify/DARE-2026-CERT-002' },
  { certNo: 'DARE-2026-CERT-003', studentName: 'Hiwot Tsegaye', program: 'Professional Makeup Artistry', issueDate: '2026-07-31', grade: 'Pass with Distinction', status: 'Issued', verificationUrl: 'https://darebeauty.edu.et/verify/DARE-2026-CERT-003' }
];

const INITIAL_FAQS = [
  { id: 'faq-1', question: 'What are the admission entry requirements?', answer: 'Minimum grade 8 or 10 completion certificate, national ID card copy, and 2 passport size photos.' }
];

const INITIAL_LOGS = [
  { id: 'log-1', action: 'Approved Application', user: 'Admin User', timestamp: '10 mins ago', ip: '197.156.65.12' },
  { id: 'log-2', action: 'Recorded Tuition Payment (REC-88401)', user: 'Registrar', timestamp: '1 hour ago', ip: '197.156.65.12' },
  { id: 'log-3', action: 'Generated Certificate DARE-2026-CERT-003', user: 'Admin User', timestamp: '3 hours ago', ip: '197.156.65.12' }
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentLang,
  onChangeLang,
  themeMode,
  onChangeTheme,
  currentUser,
  onLogout,
  onOpenSignIn,
  onOpenInstructorDashboard,
  onOpenStudentDashboard
}) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [studentsView, setStudentsView] = useState<'directory' | 'idcards'>('directory');
  const unreadNotifications = useNotifications().filter(n => !n.isRead).length;
  const sidebar = useMobileSidebar();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('All');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState(false);

  // Role Protection Definitions
  const ADMIN_ONLY_TABS: AdminTab[] = ['overview', 'admissions', 'fees'];
  const isInstructor = currentUser?.role === 'Instructor';
  const isAdmin = currentUser?.role === 'Admin';
  const isUnauthenticated = !currentUser;
  const isStudentOrApplicant = currentUser?.role === 'Student' || currentUser?.role === 'Applicant';

  // Datasets State
  // Signed in with a real (server) admin account: applications and students come from the
  // backend, so ones submitted from any phone or computer show up here. Without a server
  // session (offline demo sign-in) the built-in sample data is shown instead.
  const [liveMode] = useState(() => isAdmin && hasServerSession());
  const [students, setStudents] = useState<AdminStudent[]>(() => (liveMode ? [] : INITIAL_STUDENTS));
  const [applications, setApplications] = useState<AdminApplication[]>(() => (liveMode ? [] : INITIAL_APPLICATIONS));
  const [sync, setSync] = useState<{ state: 'idle' | 'loading' | 'error'; message?: string }>({ state: liveMode ? 'loading' : 'idle' });
  const [admissionsNotice, setAdmissionsNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const flashAdmissions = (tone: 'ok' | 'error', text: string) => {
    setAdmissionsNotice({ tone, text });
    window.setTimeout(() => setAdmissionsNotice(n => (n?.text === text ? null : n)), 6000);
  };
  // Live programs (managed on the Programs page); used for counts and registration fees.
  const programs = usePublicPrograms();
  // Every program, hidden ones included: what the admin's own forms and lookups offer.
  const allPrograms = useAdminPrograms();
  const isHidden = (p: unknown) => (p as Partial<ManagedProgram>).status === 'Hidden';
  const [instructors, setInstructors] = useState<InstructorRow[]>(() => (liveMode ? [] : INITIAL_INSTRUCTORS));
  // The sign-in link to share after registering an instructor (or making a new link).
  const [shareInvite, setShareInvite] = useState<{ name: string; phone: string | null; invite: InviteLink; isNew: boolean } | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [addInstructorError, setAddInstructorError] = useState('');
  const [addInstructorSaving, setAddInstructorSaving] = useState(false);
  const [certificates, setCertificates] = useState(INITIAL_CERTIFICATES);
  const [faqs, setFaqs] = useState(INITIAL_FAQS);
  const [logs] = useState(INITIAL_LOGS);

  /** Loads applications and students from the server. */
  const loadFromServer = useCallback(async () => {
    setSync(prev => ({ state: prev.state === 'idle' ? 'idle' : 'loading' }));
    try {
      const [apps, studs, inst] = await Promise.all([listApplications(), listStudents(), listInstructors()]);
      setApplications(apps.map(toAdminApplication));
      setStudents(studs.map(toAdminStudent));
      setInstructors(inst.map(toAdminInstructor));
      setSync({ state: 'idle' });

      // Notify about applications this browser has not seen yet (not on the very first visit).
      let seen: string[] | null = null;
      try { seen = JSON.parse(localStorage.getItem(SEEN_APPS_KEY) || 'null'); } catch { /* ignore */ }
      if (seen) {
        apps.filter(a => a.status === 'Pending Approval' && !seen!.includes(a.id)).forEach(a => pushNotification({
          title: 'New Student Application',
          message: `${a.fullName} applied for ${a.program} (${a.duration}). Review the receipt in Admissions.`,
          type: 'application',
          priority: 'high',
          tab: 'admissions',
        }));
      }
      try { localStorage.setItem(SEEN_APPS_KEY, JSON.stringify(apps.map(a => a.id))); } catch { /* ignore */ }
    } catch (e) {
      setSync({ state: 'error', message: e instanceof Error ? e.message : 'Could not load data from the server.' });
    }
  }, []);

  React.useEffect(() => {
    if (!liveMode) return;
    void loadFromServer();
    // Pick up new applications when the admin comes back to this tab, and every minute.
    const onFocus = () => { void loadFromServer(); };
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void loadFromServer(); }, 60_000);
    return () => { window.removeEventListener('focus', onFocus); window.clearInterval(timer); };
  }, [liveMode, loadFromServer]);

  // Modal / Action states
  // Application whose receipt is open in the right-side panel.
  const [receiptAppId, setReceiptAppId] = useState<string | null>(null);
  // Student whose details are open in the right-side panel.
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  // Instructor whose details are open in the right-side panel.
  const [detailInstructorId, setDetailInstructorId] = useState<string | null>(null);
  // Certificate whose details are open in the right-side panel.
  const [detailCertNo, setDetailCertNo] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  // Applications whose payment receipt the admin has opened. Approve/Reject unlock only after that,
  // so nobody is admitted (or turned away) without checking the payment.
  const [viewedReceipts, setViewedReceipts] = useState<Set<string>>(() => new Set());
  // Receipts of server applications are private files, fetched with the admin token.
  const [receiptFiles, setReceiptFiles] = useState<Record<string, { url?: string; isPdf?: boolean; error?: string }>>({});
  React.useEffect(() => {
    const app = receiptAppId ? applications.find(a => a.id === receiptAppId) : null;
    if (!app?.fromServer || receiptFiles[app.id]) return;
    if (!app.hasReceipt) { setReceiptFiles(prev => ({ ...prev, [app.id]: { error: 'No receipt was uploaded with this application.' } })); return; }
    setReceiptFiles(prev => ({ ...prev, [app.id]: {} }));
    fetchReceiptUrl(app.id)
      .then(file => setReceiptFiles(prev => ({ ...prev, [app.id]: file })))
      .catch(e => setReceiptFiles(prev => ({ ...prev, [app.id]: { error: e instanceof Error ? e.message : 'Could not load the receipt.' } })));
  }, [receiptAppId, applications, receiptFiles]);

  const openReceipt = (app: { id: string; paymentReceipt: string }) => {
    setReceiptAppId(app.id);
    setViewedReceipts(prev => (prev.has(app.id) ? prev : new Set(prev).add(app.id)));
  };
  const [addStudentModalOpen, setAddStudentModalOpen] = useState(false);
  const [addInstructorModalOpen, setAddInstructorModalOpen] = useState(false);
  const [selectedTranscriptStudent, setSelectedTranscriptStudent] = useState<typeof INITIAL_STUDENTS[0] | null>(null);
  const [selectedCertPrint, setSelectedCertPrint] = useState<typeof INITIAL_CERTIFICATES[0] | null>(null);
  // Certificates page has its own top tabs: issued certificates and student transcripts.
  const [certView, setCertView] = useState<'certificates' | 'transcripts'>('certificates');
  // Cards or table rows; each list remembers its own choice between visits.
  const [certLayout, setCertLayout] = usePersistedLayout('admin-cert-layout');
  const [admissionsLayout, setAdmissionsLayout] = usePersistedLayout('admin-admissions-layout');
  // Top tabs on Admissions: show one status at a time, pending first.
  const [admissionsFilter, setAdmissionsFilter] = useState<'Pending Approval' | 'Approved & Registered' | 'Rejected'>('Pending Approval');
  const [instructorsLayout, setInstructorsLayout] = usePersistedLayout('admin-instructors-layout');

  // ── Trash bin ────────────────────────────────────────────────────────────
  type TrashItem = {
    id: string;
    type: 'instructor' | 'student';
    label: string;        // display name
    meta: string;         // e.g. course / subjects
    deletedAt: string;    // ISO timestamp
    payload: unknown;     // full original object for restore
  };
  const [trashedItems, setTrashedItems] = useState<TrashItem[]>([]);

  // ── Confirm-delete modal ─────────────────────────────────────────────────
  type ConfirmTarget = { id: string; label: string; type: 'instructor' | 'student' };
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);

  // ── Approve application modal ────────────────────────────────────────────
  const [approveApplicationId, setApproveApplicationId] = useState<string | null>(null);

  // ── Reject application modal ─────────────────────────────────────────────
  const [rejectApplicationId, setRejectApplicationId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // ── Edit instructor modal ────────────────────────────────────────────────
  type InstructorRecord = typeof INITIAL_INSTRUCTORS[0];
  const [editInstructor, setEditInstructor] = useState<InstructorRecord | null>(null);
  const [editForm, setEditForm] = useState({
    name: '', phone: '', experience: '', subjects: [] as string[], status: 'Active',
  });

  // New Instructor Form State
  // The programs in the system (Programs page), so instructors are tied to the same names everywhere.
  const PROGRAM_OPTIONS = allPrograms.map(p => p.name);
  const hiddenNames = new Set(allPrograms.filter(isHidden).map(p => p.name));
  const defaultCourse = allPrograms[0]?.name ?? '';
  const [newInstructor, setNewInstructor] = useState({
    name: '',
    phone: '',
    experience: '',
    subjects: [] as string[],
    status: 'Active',
    // Payment arrangement fields
    paymentAmount: '',
    paymentFrequency: 'Monthly' as 'Monthly',
    paymentStartDate: new Date().toISOString().slice(0, 10),
    firstPaymentDueDate: addMonths(new Date().toISOString().slice(0, 10), 1),
  });

  // New Student Form State
  const [newStudent, setNewStudent] = useState({
    name: '',
    gender: 'Female',
    course: '',
    duration: '3 Months',
    phone: '',
    email: '',
    balance: '2,500 ETB'
  });

  // ── Finance Module State ──────────────────────────────────────────────────
  const [instructorArrangements, setInstructorArrangements] = useState<InstructorPaymentArrangement[]>([]);
  // All instructor payment records (Pending + Confirmed + Cancelled)
  const [instructorPaymentRecords, setInstructorPaymentRecords] = useState<InstructorPaymentRecord[]>([]);
  const [studentMonthlyPayments, setStudentMonthlyPayments] = useState<StudentMonthlyPayment[]>([]);
  // Income and expense ledgers — ONLY hold Confirmed entries
  const [incomeEntries, setIncomeEntries] = useState<IncomeEntry[]>([]);
  const [expenseEntries, setExpenseEntries] = useState<ExpenseEntry[]>([]);

  // Derive instructor payment schedules from arrangements + confirmed history
  const instructorPaymentSchedules: InstructorPaymentSchedule[] = instructorArrangements.map(arr => {
    const confirmedHistory = instructorPaymentRecords.filter(
      r => r.instructorId === arr.instructorId && r.status === 'Confirmed'
    );
    const lastPaid = confirmedHistory.length > 0 ? confirmedHistory[confirmedHistory.length - 1] : null;
    // Next due advances by 1 month from the last confirmed payment date
    const nextDueDate = lastPaid
      ? addMonths(lastPaid.paymentDate, 1)
      : arr.firstPaymentDueDate;
    const todayMs = new Date().setHours(0, 0, 0, 0);
    const dueMs   = new Date(nextDueDate).setHours(0, 0, 0, 0);
    const daysRemaining = Math.round((dueMs - todayMs) / 86_400_000);
    let status: InstructorPaymentSchedule['status'] = 'Upcoming';
    if (daysRemaining < 0)       status = 'Overdue';
    else if (daysRemaining === 0) status = 'Due Today';
    else if (daysRemaining <= 7)  status = 'Due Soon';
    else                          status = 'Upcoming';
    return {
      instructorId:    arr.instructorId,
      instructorName:  arr.instructorName,
      arrangement:     arr,
      nextDueDate,
      lastPaidDate:    lastPaid?.paymentDate ?? null,
      lastPaidAmount:  lastPaid?.amount ?? null,
      status,
      daysRemaining,
      history: instructorPaymentRecords.filter(r => r.instructorId === arr.instructorId),
    };
  });

  // ── Finance Handlers ──────────────────────────────────────────────────────

  const handleArrangementCreated = (arr: InstructorPaymentArrangement) => {
    setInstructorArrangements(prev => {
      const idx = prev.findIndex(a => a.instructorId === arr.instructorId);
      if (idx >= 0) { const u = [...prev]; u[idx] = arr; return u; }
      return [...prev, arr];
    });
  };

  /** Step 1: Admin records the payment (status = Pending, NOT yet in expenses) */
  const handleCreateInstructorPayment = (record: InstructorPaymentRecord) => {
    setInstructorPaymentRecords(prev => [...prev, record]);
  };

  /** Step 2: Admin confirms the transfer — marks Confirmed and logs to expenses */
  const handleConfirmInstructorPayment = (recordId: string, confirmedBy: string) => {
    const confirmedAt = new Date().toISOString();
    setInstructorPaymentRecords(prev =>
      prev.map(r => r.id === recordId ? { ...r, status: 'Confirmed' as const, confirmedAt, confirmedBy } : r)
    );
    // Log to confirmed expense ledger only now
    const record = instructorPaymentRecords.find(r => r.id === recordId);
    if (record) {
      setExpenseEntries(prev => [...prev, {
        id: `EXP-${Date.now()}`,
        type: 'Instructor Payment' as const,
        description: `Salary — ${record.instructorName} (${record.periodLabel})`,
        amount: record.amount,
        date: record.paymentDate,
        method: record.method,
        recipient: record.instructorName,
        reference: record.reference,
        relatedInstructorId: record.instructorId,
        notes: record.notes,
        status: 'Confirmed' as const,
        confirmedAt,
        confirmedBy,
        sourceId: record.id,
      }]);
    }
  };

  const handleCancelInstructorPayment = (recordId: string) => {
    setInstructorPaymentRecords(prev =>
      prev.map(r => r.id === recordId ? { ...r, status: 'Cancelled' as const } : r)
    );
  };

  const handleCreateStudentPayment = (p: StudentMonthlyPayment) => {
    setStudentMonthlyPayments(prev => [...prev, p]);
  };

  /** Admin approves student payment — marks Confirmed and logs to income */
  const handleApproveStudentPayment = (
    id: string, confirmedBy: string,
    paymentDate: string, method: string, reference: string, notes: string,
  ) => {
    const confirmedAt = new Date().toISOString();
    setStudentMonthlyPayments(prev => prev.map(p =>
      p.id === id ? { ...p, status: 'Confirmed' as const, paymentDate, method, reference, notes, confirmedAt, confirmedBy } : p
    ));
    const pmt = studentMonthlyPayments.find(p => p.id === id);
    if (pmt) {
      setIncomeEntries(prev => [...prev, {
        id: `INC-${Date.now()}`,
        type: 'Student Monthly Payment' as const,
        description: `Monthly fee — ${pmt.studentName} (${pmt.paymentMonth})`,
        amount: pmt.monthlyAmount,
        date: paymentDate,
        method,
        reference,
        relatedPersonId: pmt.studentId,
        relatedPersonName: pmt.studentName,
        notes,
        status: 'Confirmed' as const,
        confirmedAt,
        confirmedBy,
        sourceId: id,
      }]);
    }
  };

  /** Admin rejects student payment — does NOT touch income ledger */
  const handleRejectStudentPayment = (id: string, reason: string, confirmedBy: string) => {
    setStudentMonthlyPayments(prev => prev.map(p =>
      p.id === id ? { ...p, status: 'Rejected' as const, rejectionReason: reason, confirmedBy } : p
    ));
  };

  const handleAddIncome = (e: IncomeEntry) => {
    setIncomeEntries(prev => [...prev, e]);
  };

  const handleAddExpense = (e: ExpenseEntry) => {
    setExpenseEntries(prev => [...prev, e]);
  };

  /**
   * Called from Admissions tab when Admin approves an application.
   * Logs the registration fee as confirmed income.
   */
  const logRegistrationFeeAsIncome = (
    studentName: string, studentId: string,
    programName: string, feeAmount: number,
    approvedBy: string,
  ) => {
    if (feeAmount <= 0) return;
    const now = new Date().toISOString();
    setIncomeEntries(prev => [...prev, {
      id: `INC-REG-${Date.now()}`,
      type: 'Registration Fee' as const,
      description: `Registration fee — ${studentName} (${programName})`,
      amount: feeAmount,
      date: now.slice(0, 10),
      method: 'Telebirr',      // receipt was uploaded at application time
      reference: studentId,
      relatedPersonId: studentId,
      relatedPersonName: studentName,
      notes: 'Auto-logged on application approval',
      status: 'Confirmed' as const,
      confirmedAt: now,
      confirmedBy: approvedBy,
      sourceId: studentId,
    }]);
  };

  /** Shown on Admissions and Students: offline demo data, loading, or a server error. */
  const SyncBanner = () => {
    if (!liveMode) {
      return (
        <div className="flex items-start gap-2 p-3 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-warning">
          <AlertIcon className="w-4 h-4 shrink-0 mt-px" />
          <span>You're viewing sample data (offline demo sign-in). Sign out and sign in with your admin account to see real applications and students.</span>
        </div>
      );
    }
    if (sync.state === 'error') {
      return (
        <div className="flex items-start gap-2 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-danger">
          <AlertIcon className="w-4 h-4 shrink-0 mt-px" />
          <span className="flex-1">{sync.message}</span>
          <button onClick={() => void loadFromServer()} className="font-bold underline shrink-0">Try again</button>
        </div>
      );
    }
    return null;
  };

  // Search Filtered Lists
  const filteredStudents = students.filter(s => {
    const matchSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchCourse = selectedCourseFilter === 'All' || s.course.includes(selectedCourseFilter);
    return matchSearch && matchCourse;
  });

  // Handlers
  const handleApproveApplication = (id: string) => {
    if (!viewedReceipts.has(id)) return; // receipt must be checked first
    setApproveApplicationId(id);
  };

  const [reviewBusy, setReviewBusy] = useState(false);

  const logFeeForApproval = (name: string, studentId: string, programName: string) => {
    const matchedProgram = allPrograms.find(p => p.name === programName) as Partial<ManagedProgram> | undefined;
    logRegistrationFeeAsIncome(name, studentId, programName, matchedProgram?.fee ?? 0, currentUser?.fullName || 'Admin');
  };

  const confirmApproveApplication = async () => {
    if (!approveApplicationId) return;
    const app = applications.find(a => a.id === approveApplicationId);
    if (!app) { setApproveApplicationId(null); return; }

    if (app.fromServer) {
      setReviewBusy(true);
      try {
        const { application, student } = await approveApplication(app.id);
        setApplications(prev => prev.map(a => (a.id === app.id ? toAdminApplication(application) : a)));
        const mapped = toAdminStudent(student);
        setStudents(prev => (prev.some(st => st.id === mapped.id) ? prev.map(st => (st.id === mapped.id ? mapped : st)) : [...prev, mapped]));
        if (!app.studentId) logFeeForApproval(app.name, student.id, app.program);
        flashAdmissions('ok', `${app.name} is now registered as student ${student.id}. They appear in Students.`);
        void loadFromServer();
      } catch (e) {
        flashAdmissions('error', e instanceof AdmissionsApiError ? e.message : 'Could not approve the application.');
      } finally {
        setReviewBusy(false);
        setApproveApplicationId(null);
      }
      return;
    }

    // Offline demo data
    setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: 'Approved & Registered' } : a));
    const newRegId = `REG-2026-0${students.length + 1}`;
    setStudents(prev => [...prev, {
      id: newRegId, name: app.name, gender: 'Female', course: app.program, duration: app.duration,
      status: 'Active', phone: app.phone, email: app.email, attendance: 100, feeStatus: 'Pending',
      balance: '2,500 ETB', competency: 'Competent', regDate: new Date().toISOString().slice(0, 10),
    }]);
    logFeeForApproval(app.name, newRegId, app.program);
    setApproveApplicationId(null);
  };

  const handleRejectApplication = (id: string) => {
    if (!viewedReceipts.has(id)) return; // receipt must be checked first
    setRejectApplicationId(id);
    setRejectionReason('');
  };

  const confirmRejectApplication = async () => {
    if (!rejectApplicationId) return;
    const app = applications.find(a => a.id === rejectApplicationId);
    const reason = rejectionReason.trim() || 'No reason provided';
    if (app?.fromServer) {
      setReviewBusy(true);
      try {
        const updated = await rejectApplication(app.id, reason);
        setApplications(prev => prev.map(a => (a.id === app.id ? toAdminApplication(updated) : a)));
        flashAdmissions('ok', `${app.name}'s application was rejected.`);
      } catch (e) {
        flashAdmissions('error', e instanceof AdmissionsApiError ? e.message : 'Could not reject the application.');
      } finally {
        setReviewBusy(false);
      }
    } else {
      setApplications(prev => prev.map(a => a.id === rejectApplicationId ? { ...a, status: 'Rejected', rejectionReason: reason } : a));
    }
    setRejectApplicationId(null);
    setRejectionReason('');
  };

  /**
   * Restore: an approved or rejected application goes back to Pending (under review). An approved
   * applicant keeps their student record, but cannot log in again until it is approved again.
   */
  const handleRestoreApplication = async (id: string) => {
    const app = applications.find(a => a.id === id);
    if (!app) return;
    if (app.status === 'Approved & Registered' && !window.confirm(
      `Restore ${app.name}'s application to Pending?\n\nTheir login will show "Under review" until you approve it again. Their student record is kept.`,
    )) return;
    if (app.fromServer) {
      try {
        const updated = await reopenApplication(id);
        setApplications(prev => prev.map(a => (a.id === id ? toAdminApplication(updated) : a)));
        flashAdmissions('ok', `${app.name}'s application was restored to Pending.`);
      } catch (e) {
        flashAdmissions('error', e instanceof AdmissionsApiError ? e.message : 'Could not restore the application.');
      }
      return;
    }
    setApplications(prev => prev.map(a => (a.id === id ? { ...a, status: 'Pending Approval', rejectionReason: '' } : a)));
    flashAdmissions('ok', `${app.name}'s application was restored to Pending.`);
  };
  const admissionCounts = {
    'Pending Approval': applications.filter(a => a.status === 'Pending Approval').length,
    'Approved & Registered': applications.filter(a => a.status === 'Approved & Registered').length,
    'Rejected': applications.filter(a => a.status === 'Rejected').length,
  };
  const filteredApplications = applications.filter(a => a.status === admissionsFilter);

  const [addStudentError, setAddStudentError] = useState('');
  const handleAddStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudent.name || !newStudent.phone) return;
    if (!isEthiopianPhone(newStudent.phone)) { setAddStudentError(PHONE_ERROR); return; }
    const course = newStudent.course || defaultCourse;
    if (!course) { setAddStudentError('Add a program on the Programs page first.'); return; }
    setAddStudentError('');
    if (liveMode) {
      try {
        const created = await createStudent({
          name: newStudent.name.trim(),
          gender: newStudent.gender,
          course,
          duration: newStudent.duration,
          phone: newStudent.phone.trim(),
          email: newStudent.email.trim() || undefined,
          balance: parseBirr(newStudent.balance),
        });
        setStudents(prev => [...prev, toAdminStudent(created)]);
      } catch (err) {
        setAddStudentError(err instanceof AdmissionsApiError ? err.message : 'Could not add the student.');
        return;
      }
    } else {
      const newId = `REG-2026-0${students.length + 1}`;
      setStudents(prev => [...prev, {
        id: newId, name: newStudent.name, gender: newStudent.gender as 'Male' | 'Female', course,
        duration: newStudent.duration, status: 'Active', phone: newStudent.phone,
        email: newStudent.email || `${newStudent.name.toLowerCase().replace(/\s+/g, '')}@gmail.com`,
        attendance: 100, feeStatus: 'Pending', balance: newStudent.balance, competency: 'Competent',
        regDate: new Date().toISOString().slice(0, 10),
      }]);
    }
    setAddStudentModalOpen(false);
    setNewStudent({ name: '', gender: 'Female', course: '', duration: '3 Months', phone: '', email: '', balance: '2,500 ETB' });
  };

  const handleDeleteStudent = (id: string) => {
    const s = students.find(st => st.id === id);
    if (!s) return;
    setConfirmTarget({ id, type: 'student', label: s.name });
  };

  // Called when admin clicks "Yes, Delete" in the confirm modal
  const handleConfirmDelete = () => {
    if (!confirmTarget) return;
    const { id, type } = confirmTarget;

    // Special case: empty entire trash
    if (id === '__all__') {
      setTrashedItems([]);
      setConfirmTarget(null);
      return;
    }

    if (type === 'student') {
      const s = students.find(st => st.id === id);
      if (s && liveMode) {
        deleteStudent(id).catch(e => flashAdmissions('error', e instanceof Error ? e.message : 'Could not delete the student on the server.'));
      }
      if (s) {
        setTrashedItems(prev => [{
          id: `trash-${Date.now()}`,
          type: 'student',
          label: s.name,
          meta: `${s.course} · ${s.duration}`,
          deletedAt: new Date().toISOString(),
          payload: s,
        }, ...prev]);
        setStudents(prev => prev.filter(st => st.id !== id));
      }
    }

    if (type === 'instructor') {
      const ins = instructors.find(i => i.id === id);
      if (ins) {
        setTrashedItems(prev => [{
          id: `trash-${Date.now()}`,
          type: 'instructor',
          label: ins.name,
          meta: (ins.subjects ?? [ins.course]).join(', '),
          deletedAt: new Date().toISOString(),
          payload: ins,
        }, ...prev]);
        setInstructors(prev => prev.filter(i => i.id !== id));
        if (liveMode) {
          deleteInstructor(id).catch(e => flashAdmissions('error', e instanceof Error ? e.message : 'Could not delete the instructor on the server.'));
        }
      }
    }

    setConfirmTarget(null);
  };

  const handleEditInstructorSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editInstructor) return;
    if (!editForm.name.trim() || !editForm.phone.trim()) return;
    if (!isEthiopianPhone(editForm.phone)) { alert(PHONE_ERROR); return; }
    if (editForm.subjects.length === 0) {
      alert('Please select at least one subject.');
      return;
    }
    if (liveMode) {
      const id = editInstructor.id;
      updateInstructor(id, {
        name: editForm.name.trim(), phone: editForm.phone.trim(), subjects: editForm.subjects,
        experience: editForm.experience.trim() || undefined, status: editForm.status,
      })
        .then(saved => { setInstructors(prev => prev.map(i => (i.id === id ? toAdminInstructor(saved) : i))); setEditInstructor(null); })
        .catch(err => alert(err instanceof Error ? err.message : 'Could not save the instructor.'));
      return;
    }
    setInstructors(prev => prev.map(i =>
      i.id === editInstructor.id
        ? { ...i, ...editForm, course: editForm.subjects[0] }
        : i
    ));
    setEditInstructor(null);
  };

  /** A new sign-in link for an instructor (the old one stops working), shown to share. */
  const handleSendInvite = async (ins: InstructorRow) => {
    setInviteBusyId(ins.id);
    try {
      const res = await sendInstructorInvite(ins.id);
      setInstructors(prev => prev.map(i => (i.id === ins.id ? toAdminInstructor(res.data) : i)));
      setShareInvite({ name: res.data.name, phone: res.data.phone, invite: res.invite, isNew: false });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not make a sign-in link.');
    } finally {
      setInviteBusyId(null);
    }
  };

  const handleAddInstructorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddInstructorError('');
    if (!newInstructor.name.trim() || !newInstructor.phone.trim()) return;
    if (!isEthiopianPhone(newInstructor.phone)) { setAddInstructorError(PHONE_ERROR); return; }
    if (newInstructor.subjects.length === 0) {
      setAddInstructorError('Please select at least one subject the instructor teaches.');
      return;
    }
    let newId = `INS-${100 + instructors.length + 1}`;
    if (liveMode) {
      // Saved on the server with a sign-in account; the instructor creates their password with the link.
      setAddInstructorSaving(true);
      try {
        const res = await createInstructor({
          name: newInstructor.name.trim(), phone: newInstructor.phone.trim(), subjects: newInstructor.subjects,
          experience: newInstructor.experience.trim() || undefined, status: newInstructor.status,
        });
        newId = res.data.id;
        setInstructors(prev => [...prev, toAdminInstructor(res.data)]);
        setShareInvite({ name: res.data.name, phone: res.data.phone, invite: res.invite, isNew: true });
      } catch (err) {
        const fields = (err as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {};
        setAddInstructorError(Object.values(fields)[0]?.[0] ?? (err instanceof Error ? err.message : 'Could not register the instructor.'));
        return;
      } finally {
        setAddInstructorSaving(false);
      }
    } else setInstructors(prev => [
      ...prev,
      {
        id: newId,
        name: newInstructor.name.trim(),
        course: newInstructor.subjects[0],           // primary course (legacy field)
        subjects: newInstructor.subjects,
        phone: newInstructor.phone.trim(),
        experience: newInstructor.experience.trim() || '1 Year',
        rating: 4.5,
        activeStudents: 0,
        status: newInstructor.status,
      },
    ]);
    // Create payment arrangement if amount is provided
    if (newInstructor.paymentAmount && parseFloat(newInstructor.paymentAmount) > 0) {
      const startDate = newInstructor.paymentStartDate || new Date().toISOString().slice(0, 10);
      const arr: InstructorPaymentArrangement = {
        instructorId: newId,
        instructorName: newInstructor.name.trim(),
        paymentAmount: parseFloat(newInstructor.paymentAmount),
        paymentFrequency: 'Monthly',
        paymentStartDate: startDate,
        firstPaymentDueDate: newInstructor.firstPaymentDueDate || calcFirstPaymentDue(startDate),
      };
      handleArrangementCreated(arr);
    }
    setAddInstructorModalOpen(false);
    setNewInstructor({
      name: '', phone: '', experience: '', subjects: [], status: 'Active',
      paymentAmount: '', paymentFrequency: 'Monthly',
      paymentStartDate: new Date().toISOString().slice(0, 10),
      firstPaymentDueDate: addMonths(new Date().toISOString().slice(0, 10), 1),
    });
  };

  const handleGenerateCertificate = (student: typeof INITIAL_STUDENTS[0]) => {
    const certNum = `DARE-2026-CERT-00${certificates.length + 1}`;
    const newCert = {
      certNo: certNum,
      studentName: student.name,
      program: student.course,
      issueDate: new Date().toISOString().slice(0, 10),
      grade: student.attendance > 90 ? 'Pass with Distinction' : 'Pass with Merit',
      status: 'Issued',
      verificationUrl: `https://darebeauty.edu.et/verify/${certNum}`
    };
    setCertificates(prev => [newCert, ...prev]);
    setSelectedCertPrint(newCert);
  };

  // Print Certificate Handler (using Student Dashboard format)
  const handlePrintCertificate = (cert: typeof INITIAL_CERTIFICATES[0]) => {
    const win = window.open('', '_blank');
    if (!win) return;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Certificate - ${cert.studentName}</title>
          <style>
            @page { size: landscape; margin: 0; }
            body { font-family: 'Georgia', serif; background: #fff; margin: 0; padding: 40px; color: #111; text-align: center; }
            .cert-box { border: 12px double #D4AF37; padding: 50px; position: relative; background: radial-gradient(circle, #ffffff 60%, #fffdf0 100%); min-height: 520px; }
            .header { font-size: 32px; font-weight: bold; text-transform: uppercase; letter-spacing: 2px; color: #111; }
            .amharic { font-size: 18px; color: #666; margin-top: 5px; }
            .award { font-size: 16px; text-transform: uppercase; letter-spacing: 3px; margin-top: 30px; color: #D4AF37; font-weight: bold; }
            .name { font-size: 38px; font-family: 'Times New Roman', serif; font-weight: bold; color: #111; margin: 20px 0; border-bottom: 2px solid #D4AF37; display: inline-block; padding: 0 30px; }
            .desc { font-size: 16px; max-width: 700px; margin: 0 auto; line-height: 1.6; color: #333; }
            .footer { margin-top: 50px; display: flex; justify-content: space-around; align-items: flex-end; }
            .sig { border-top: 1px solid #111; width: 200px; padding-top: 5px; font-size: 12px; text-transform: uppercase; font-family: sans-serif; }
            .qr { font-family: sans-serif; font-size: 10px; color: #777; border: 1px solid #ccc; padding: 8px; border-radius: 6px; }
          </style>
        </head>
        <body>
          <div class="cert-box">
            <div class="header">Dare Women's & Men's Beauty Training Institute</div>
            <div class="amharic">ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም</div>
            <div class="award">Official Vocational Qualification Certificate</div>
            
            <p style="margin-top: 25px; font-size: 14px; text-transform: uppercase; color: #555;">This is to certify that</p>
            <div class="name">${cert.studentName}</div>
            
            <div class="desc">
              has successfully fulfilled all academic and practical lab requirements in
              <br/><strong>${cert.program}</strong>
              <br/>with a final grade evaluation of <strong>${cert.grade}</strong>.
            </div>

            <div class="footer">
              <div class="sig">Institute Director</div>
              <div class="qr">
                <div>VERIFICATION CODE: ${cert.certNo}</div>
                <div>${cert.verificationUrl}</div>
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

  // Transcript modal — opens in-dashboard (same pattern as Certificate modal)
  const openTranscript = (student: typeof INITIAL_STUDENTS[0]) => {
    setSelectedTranscriptStudent(student);
  };

  // Print helper used inside the transcript modal
  const printTranscriptModal = (student: typeof INITIAL_STUDENTS[0]) => {
    const win = window.open('', '_blank');
    if (!win) return;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Academic Transcript - ${student.name}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #111; }
            .header { border-bottom: 2px solid #D4AF37; padding-bottom: 20px; text-align: center; }
            .title { font-size: 22px; font-weight: bold; font-family: serif; color: #111; }
            .sub { font-size: 12px; color: #666; text-transform: uppercase; letter-spacing: 1px; }
            .meta { margin: 25px 0; display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th { background: #111; color: #D4AF37; padding: 10px; text-align: left; font-size: 11px; text-transform: uppercase; }
            td { padding: 10px; border-bottom: 1px solid #eee; font-size: 12px; }
            .stamp { margin-top: 50px; text-align: right; font-weight: bold; color: #D4AF37; border-top: 1px solid #ddd; padding-top: 10px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">DARE WOMEN'S & MEN'S BEAUTY INSTITUTE</div>
            <div class="sub">Official Academic Transcript & Practical Assessment Report</div>
          </div>
          <div class="meta">
            <div><strong>Student ID:</strong> ${student.id}</div>
            <div><strong>Full Name:</strong> ${student.name}</div>
            <div><strong>Program:</strong> ${student.course}</div>
            <div><strong>Duration:</strong> ${student.duration}</div>
            <div><strong>Overall Attendance:</strong> ${student.attendance}%</div>
            <div><strong>Competency Status:</strong> ${student.competency}</div>
          </div>
          <table>
            <thead>
              <tr><th>Training Unit Module</th><th>Hours</th><th>Practical Score</th><th>Grade Result</th></tr>
            </thead>
            <tbody>
              <tr><td>Safety, Sanitation & Hygiene Protocols</td><td>40 Hours</td><td>98%</td><td>Highly Competent</td></tr>
              <tr><td>Professional Hair Cutting & Blowdry Techniques</td><td>80 Hours</td><td>92%</td><td>Competent</td></tr>
              <tr><td>Chemical Processing, Dyeing & Weaving</td><td>70 Hours</td><td>95%</td><td>Highly Competent</td></tr>
              <tr><td>Client Care & Beauty Salon Ethics</td><td>30 Hours</td><td>96%</td><td>Highly Competent</td></tr>
            </tbody>
          </table>
          <div class="stamp">
            <div>Authorized Registrar Signature & Seal</div>
            <div>Dare Beauty Institute • Tsara Tsion, Burayu, Sheger City</div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `;
    win.document.write(html);
    win.document.close();
  };

  // Opens the Edit Instructor drawer (used by both the card and table views).
  const startEditInstructor = (ins: typeof instructors[number]) => {
    setEditInstructor(ins);
    setEditForm({
      name: ins.name,
      phone: ins.phone,
      experience: ins.experience,
      subjects: ins.subjects ?? [ins.course],
      status: ins.status,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-base)]/95 backdrop-blur-md flex flex-col font-sans text-[var(--text-primary)] overflow-hidden">
      {/* Top Navigation Bar */}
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
                Enterprise Admin Portal
              </span>
            </h1>
            <p className="hidden sm:block text-[11px] text-[var(--text-secondary)] truncate">
              ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም
            </p>
          </div>
        </div>

        {/* Top Controls & Profile Info */}
        <div className="flex items-center gap-1.5 sm:gap-3 text-xs shrink-0">
          {/* Active Role Status Badge */}
          {currentUser && (
            <div className={`hidden sm:flex px-2.5 py-1 rounded-md text-[10px] font-mono font-bold items-center space-x-1 border ${
              isAdmin
                ? 'bg-amber-500/20 text-warning border-amber-500/40'
                : isInstructor
                ? 'bg-emerald-500/20 text-success border-emerald-500/40'
                : 'bg-blue-500/20 text-info border-blue-500/40'
            }`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{currentUser.role} Role</span>
            </div>
          )}

          {/* Global Search Bar */}
          <div className="relative hidden md:block">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-secondary)]" />
            <input
              type="text"
              placeholder="Search records, students, certs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-[var(--bg-input)] text-xs pl-8 pr-4 py-1.5 rounded-md border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-gold w-64"
            />
          </div>

          {/* Language Dropdown */}
          <DashboardLangDropdown currentLang={currentLang} onChangeLang={onChangeLang} />

          {/* Theme Switcher */}
          <button
            onClick={() => onChangeTheme(themeMode === 'light' ? 'dark' : 'light')}
            className="p-1.5 rounded-md bg-[var(--bg-glass)] hover:bg-hover text-[var(--text-secondary)] transition-all border border-[var(--border-default)]"
            title="Toggle Light/Dark Theme"
          >
            {themeMode === 'light' ? <Sun className="w-4 h-4 text-warning" /> : <Moon className="w-4 h-4 text-gold-ink" />}
          </button>

          {/* Notifications Bell — lives in dashboard, not landing page */}
          <NotificationCenter
            currentLang={currentLang}
            onOpenAll={() => setActiveTab('notifications')}
          />

          <button
            onClick={onLogout}
            title="Sign Out"
            className="p-1.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger hover:text-danger transition-all border border-red-500/20"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container Layout (Sidebar + Main Workspace Pane) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar Navigation */}
        <SidebarBackdrop open={sidebar.open} onClose={sidebar.close} />
        <MobileTabBar
          items={[
            { id: 'overview', label: 'Overview', icon: <LayoutDashboard /> },
            { id: 'students', label: 'Students', icon: <Users /> },
            { id: 'admissions', label: 'Admissions', icon: <FileText />, badge: applications.filter(a => a.status === 'Pending Approval').length },
            { id: 'finance', label: 'Finance', icon: <DollarSign /> },
          ]}
          active={activeTab}
          onSelect={setActiveTab}
          moreOpen={sidebar.open}
          onMore={sidebar.toggle}
        />
        <aside className={sidebarClasses(sidebar.open)} onClick={sidebar.closeOnNavigate}>
          <div className="space-y-1">
            <div className="relative md:hidden mb-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Search records, students, certs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[var(--bg-input)] text-xs pl-8 pr-4 py-2 rounded-md border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-gold"
              />
            </div>
            <div className="px-3 py-2 text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest font-bold flex items-center justify-between">
              <span>Main</span>
              {isInstructor && <span className="text-warning font-bold text-[9px]">Restricted</span>}
            </div>

            <button
              onClick={() => setActiveTab('overview')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between transition-all ${
                activeTab === 'overview'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <div className="flex items-center space-x-3">
                <LayoutDashboard className="w-4 h-4" />
                <span>Overview</span>
              </div>
              {isInstructor && <Lock className="w-3.5 h-3.5 text-warning" aria-label="Admin Only Page" />}
            </button>

            <button
              onClick={() => setActiveTab('students')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'students'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Students</span>
              <span className="ml-auto font-mono text-[10px] bg-hover px-2 py-0.5 rounded-full">{students.length}</span>
            </button>

            <button
              onClick={() => setActiveTab('admissions')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between transition-all ${
                activeTab === 'admissions'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <div className="flex items-center space-x-3">
                <FileText className="w-4 h-4" />
                <span>Admissions</span>
              </div>
              {isInstructor ? (
                <Lock className="w-3.5 h-3.5 text-warning" aria-label="Admin Only Page" />
              ) : (
                applications.filter(a => a.status === 'Pending Approval').length > 0 && (
                  <span className="font-mono text-[10px] bg-amber-500 text-black px-1.5 py-0.5 rounded-full font-bold">
                    {applications.filter(a => a.status === 'Pending Approval').length}
                  </span>
                )
              )}
            </button>

            <button
              onClick={() => setActiveTab('programs')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'programs'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Programs</span>
            </button>

            <button
              onClick={() => setActiveTab('instructors')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'instructors'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Instructors</span>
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
            </button>

            <button
              onClick={() => setActiveTab('certificates')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'certificates'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Award className="w-4 h-4 text-warning" />
              <span>Certificates</span>
            </button>

            <button
              onClick={() => setActiveTab('fees')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between transition-all ${
                activeTab === 'fees'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <div className="flex items-center space-x-3">
                <CreditCard className="w-4 h-4" />
                <span>Fees</span>
              </div>
              {isInstructor && <Lock className="w-3.5 h-3.5 text-warning" aria-label="Admin Only Page" />}
            </button>

            <div className="pt-3 px-3 py-2 text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest font-bold">
              System
            </div>

            <button
              onClick={() => setActiveTab('finance')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between transition-all ${
                activeTab === 'finance'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <div className="flex items-center space-x-3">
                <DollarSign className="w-4 h-4" />
                <span>Finance</span>
              </div>
              {instructorPaymentSchedules.some(s => s.status === 'Overdue' || s.status === 'Due Today') && (
                <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
              )}
            </button>

            <button
              onClick={() => setActiveTab('notifications')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between transition-all ${
                activeTab === 'notifications'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Bell className="w-4 h-4" />
                <span>Notifications</span>
              </div>
              {unreadNotifications > 0 && (
                <span className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full ${activeTab === 'notifications' ? 'bg-black/15' : 'bg-gold text-black'}`}>
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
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

            {/* ── Trash ── */}
            <button
              onClick={() => setActiveTab('trash')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-between transition-all ${
                activeTab === 'trash'
                  ? 'bg-red-500/20 text-danger shadow-md font-bold border border-red-500/30'
                  : 'text-[var(--text-secondary)] hover:text-danger hover:bg-red-500/10'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Trash2 className="w-4 h-4" />
                <span>Trash</span>
              </div>
              {trashedItems.length > 0 && (
                <span className="font-mono text-[10px] bg-red-500 text-white px-1.5 py-0.5 rounded-full font-bold">
                  {trashedItems.length}
                </span>
              )}
            </button>
          </div>

          {/* Signed-in account + sign out */}
          <SidebarProfile
            name={currentUser?.fullName || 'Administrator'}
            role={currentUser?.role === 'Admin' || !currentUser?.role ? 'Administrator' : currentUser.role}
            active={activeTab === 'settings'}
            onOpenSettings={() => setActiveTab('settings')}
            onSignOut={onLogout}
          />
        </aside>

        {/* Workspace Panel */}
        <main className="flex-1 min-w-0 bg-[var(--bg-sidebar)] text-[var(--text-primary)] overflow-y-auto overflow-x-hidden p-3 sm:p-6 pb-24 sm:pb-24">
          {/* GUARD 1: Unauthenticated or Non-Staff Role Guard */}
          {(isUnauthenticated || isStudentOrApplicant) ? (
            <div className="max-w-2xl mx-auto py-16 px-6">
              <div className="p-8 rounded-lg bg-[var(--bg-panel)] border border-gold/40 shadow-2xl space-y-6 text-center">
                <div className="w-16 h-16 rounded-md bg-gold/20 text-gold-ink border border-gold/30 flex items-center justify-center mx-auto shadow-inner">
                  <Lock className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-gold/20 text-gold-ink font-mono text-xs font-bold uppercase tracking-wider border border-gold/30">
                    Route Protection Policy Active
                  </span>
                  <h2 className="text-2xl font-serif font-bold text-[var(--text-primary)] pt-1">
                    Admin Portal Authentication Required
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                    The Enterprise Admin Dashboard is restricted to authorized <strong className="text-gold-ink">Admin</strong> accounts. {isStudentOrApplicant ? `Your account role is currently set to '${currentUser?.role}'.` : 'Please sign in with Admin credentials.'}
                  </p>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  {onOpenSignIn && (
                    <button
                      onClick={onOpenSignIn}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light shadow-lg flex items-center justify-center space-x-2"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Sign In as Admin</span>
                    </button>
                  )}
                  <button
                    onClick={() => navigate('/')}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-hover text-[var(--text-primary)] font-semibold text-xs hover:bg-hover-strong border border-[var(--border-default)]"
                  >
                    Exit Portal
                  </button>
                </div>
              </div>
            </div>
          ) : isInstructor && ADMIN_ONLY_TABS.includes(activeTab) ? (
            /* GUARD 2: Instructor Restricted Management Tab Guard */
            <div className="max-w-3xl mx-auto py-12 px-6">
              <div className="p-8 rounded-lg bg-[var(--bg-panel)] border border-amber-500/40 shadow-2xl space-y-6 text-center relative overflow-hidden">
                <div className="w-16 h-16 rounded-md bg-amber-500/20 text-warning border border-amber-500/30 flex items-center justify-center mx-auto shadow-inner">
                  <ShieldAlert className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-amber-500/20 text-warning font-mono text-xs font-bold uppercase tracking-wider border border-amber-500/30">
                    Route Protection Policy Active
                  </span>
                  <h2 className="text-2xl font-serif font-bold text-[var(--text-primary)] pt-1">
                    Admin Management Access Restricted
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
                    Access to institute management pages (<span className="text-gold-ink font-mono font-bold uppercase">{activeTab}</span>) is restricted to <strong className="text-[var(--text-primary)]">Admin</strong> role privileges. Your role is <strong className="text-gold-ink">Instructor</strong>, which is restricted to class-related activities.
                  </p>
                </div>

                {/* Authorized Class Activities Quick Links */}
                <div className="p-4 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)] text-left space-y-3">
                  <div className="text-[11px] font-mono text-[var(--text-secondary)] uppercase font-bold flex items-center space-x-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-success" />
                    <span>Your Authorized Class-Related Activities:</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <button
                      onClick={() => setActiveTab('students')}
                      className="p-2.5 rounded-md bg-[var(--bg-glass)] hover:bg-gold hover:text-black border border-[var(--border-default)] text-[var(--text-primary)] transition-all font-semibold flex items-center space-x-2"
                    >
                      <Users className="w-4 h-4 text-gold-ink" />
                      <span>Student Roster</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('attendance')}
                      className="p-2.5 rounded-md bg-[var(--bg-glass)] hover:bg-gold hover:text-black border border-[var(--border-default)] text-[var(--text-primary)] transition-all font-semibold flex items-center space-x-2"
                    >
                      <CalendarCheck className="w-4 h-4 text-gold-ink" />
                      <span>Attendance Logs</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('programs')}
                      className="p-2.5 rounded-md bg-[var(--bg-glass)] hover:bg-gold hover:text-black border border-[var(--border-default)] text-[var(--text-primary)] transition-all font-semibold flex items-center space-x-2"
                    >
                      <BookOpen className="w-4 h-4 text-gold-ink" />
                      <span>Syllabus Tracks</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('certificates')}
                      className="p-2.5 rounded-md bg-[var(--bg-glass)] hover:bg-gold hover:text-black border border-[var(--border-default)] text-[var(--text-primary)] transition-all font-semibold flex items-center space-x-2"
                    >
                      <Award className="w-4 h-4 text-gold-ink" />
                      <span>Certificates View</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    onClick={() => setActiveTab('students')}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-md bg-gradient-to-r from-gold to-gold text-black font-bold text-xs hover:brightness-110 shadow-lg flex items-center justify-center space-x-2"
                  >
                    <span>Go to Class Activities (Student Roster)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {onOpenInstructorDashboard && (
                    <button
                      onClick={() => {
                        onOpenInstructorDashboard();
                      }}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-bold text-xs flex items-center justify-center space-x-2 border border-[var(--border-default)]"
                    >
                      <UserCheck className="w-4 h-4 text-gold-ink" />
                      <span>Open Dedicated Instructor Portal</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Instructor Restricted Mode Informational Banner */}
              {isInstructor && (
                <div className="p-3 mb-6 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-warning flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <ShieldAlert className="w-4 h-4 text-warning shrink-0" />
                    <span>
                      <strong>Instructor Restricted Mode:</strong> You are accessing class-related activities. Institute management pages are locked.
                    </span>
                  </div>
                  {onOpenInstructorDashboard && (
                    <button
                      onClick={() => {
                        onOpenInstructorDashboard();
                      }}
                      className="px-3 py-1 rounded-md bg-gold text-black font-bold text-[11px] hover:bg-gold-light shrink-0 ml-2 shadow-sm"
                    >
                      Open Instructor Portal
                    </button>
                  )}
                </div>
              )}

              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Dashboard Banner */}
              <div className="p-6 rounded-lg bg-gradient-to-r from-[var(--bg-base)] via-[var(--bg-panel)] to-[var(--bg-base)] border border-gold/40 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center space-x-2 text-gold-ink text-xs font-mono font-bold uppercase tracking-widest mb-1">
                    <span>Live Operational Command Center</span>
                  </div>
                  <h2 className="text-2xl font-serif font-bold text-[var(--text-primary)]">
                    Welcome back, {currentUser?.fullName || 'Institute Director'}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xl">
                    Monitoring 1,455 active students across {programs.length} accredited vocational beauty programs in Addis Ababa, Ethiopia.
                  </p>
                </div>

                <div className="flex items-center space-x-3">
                  <button
                    onClick={() => setAddStudentModalOpen(true)}
                    className="px-4 py-2.5 rounded-md bg-gradient-to-r from-gold to-gold text-black font-bold text-xs shadow-lg hover:brightness-110 transition-all flex items-center space-x-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Register New Student</span>
                  </button>
                </div>
              </div>

              {/* Quick Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <StatCard label="Students" value="1,455" icon={<Users />} tone="gold" hint="+18.4% this term" hintTone="success" />
                <StatCard label="Programs" value={programs.length} icon={<BookOpen />} tone="info" hint="On the website" hintTone="neutral" />
                <StatCard label="Instructors" value="14" icon={<UserCog />} tone="neutral" hint="100% certified" hintTone="success" />
                <StatCard
                  label="Admissions"
                  value={applications.filter(a => a.status === 'Pending Approval').length}
                  icon={<UserCheck />}
                  tone="warning"
                  hint="Awaiting review"
                />
                <StatCard label="Certificates" value="480+" icon={<Award />} tone="gold" hint="Issued to date" hintTone="neutral" />
                <StatCard label="Revenue" value="420K" unit="ETB" icon={<DollarSign />} tone="success" hint="+12% vs July" />
              </div>

              {/* Recent Activity Logs Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)]">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] mb-4 flex items-center justify-between">
                    <span>Recent Student Registrations</span>
                    <button onClick={() => setActiveTab('students')} className="text-xs text-gold-ink hover:underline">View All</button>
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--border-default)] text-[var(--text-secondary)] uppercase font-mono text-[10px]">
                          <th className="py-2">ID</th>
                          <th className="py-2">Student Name</th>
                          <th className="py-2">Course Track</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {students.slice(0, 5).map(s => (
                          <tr key={s.id} className="hover:bg-hover">
                            <td className="py-2 font-mono text-gold-ink font-bold">{s.id}</td>
                            <td className="py-2 font-semibold text-[var(--text-primary)]">{s.name}</td>
                            <td className="py-2 text-[var(--text-secondary)]">{s.course}</td>
                            <td className="py-2">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-success text-[10px] font-bold">
                                {s.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)]">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] mb-4 flex items-center justify-between">
                    <span>Audit Trail Log</span>
                    <Activity className="w-4 h-4 text-gold-ink" />
                  </h3>
                  <div className="space-y-3">
                    {logs.map(log => (
                      <div key={log.id} className="p-3 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)] text-xs">
                        <div className="font-bold text-[var(--text-primary)]">{log.action}</div>
                        <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)] mt-1">
                          <span>By: {log.user}</span>
                          <span>{log.timestamp}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: STUDENTS */}
          {activeTab === 'students' && (
            <div className="space-y-6">
              <SyncBanner />
              {/* Students page tabs: the directory, and (admins) the students' ID cards. */}
              {isAdmin && (
                <nav className="flex gap-1 border-b border-[var(--border-default)]" aria-label="Students sections">
                  {([
                    ['directory', 'Student Directory', <Users key="d" className="w-4 h-4" />],
                    ['idcards', 'Student ID Cards', <IdCard key="i" className="w-4 h-4" />],
                  ] as const).map(([id, label, icon]) => (
                    <button
                      key={id}
                      onClick={() => setStudentsView(id)}
                      aria-current={studentsView === id ? 'page' : undefined}
                      className={`-mb-px px-4 py-2.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors ${
                        studentsView === id
                          ? 'border-gold text-gold-ink'
                          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {icon}
                      {label}
                    </button>
                  ))}
                </nav>
              )}
              {isAdmin && studentsView === 'idcards' ? (
                liveMode ? (
                  <StudentIdCardsPanel refreshKey={students.map(s => `${s.id}|${s.name}|${s.course}|${s.status}`).join(',')} />
                ) : (
                  <div className="p-6 rounded-lg border border-[var(--border-default)] bg-[var(--bg-panel)] text-sm text-[var(--text-secondary)]">
                    Student ID cards are kept on the server. Sign in with your admin account to view, print and download them.
                  </div>
                )
              ) : (<>
              {/* New registrations become students only after approval: point the admin there. */}
              {(() => {
                const waiting = applications.filter(a => a.status === 'Pending Approval');
                if (waiting.length === 0) return null;
                return (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-md border border-gold/40 bg-gold/10">
                    <div className="w-10 h-10 rounded-md bg-gold/20 text-gold-ink flex items-center justify-center shrink-0">
                      <UserPlusIcon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-bold text-[var(--text-primary)]">
                        {waiting.length} new registration{waiting.length === 1 ? '' : 's'} waiting for approval
                      </p>
                      <p className="text-[var(--text-secondary)] mt-0.5 truncate">
                        {waiting.slice(0, 3).map(a => a.name).join(', ')}{waiting.length > 3 ? ` and ${waiting.length - 3} more` : ''}.
                        {' '}They appear in this list once you check the receipt and approve them.
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('admissions')}
                      className="px-4 py-2.5 rounded-md bg-gold text-black text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap"
                    >
                      Review in Admissions
                    </button>
                  </div>
                );
              })()}
              {liveMode && sync.state === 'loading' && students.length === 0 && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]"><LoaderIcon className="w-4 h-4 animate-spin" /> Loading students…</div>
              )}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Student Management Directory</h2>
                  <p className="text-xs text-[var(--text-secondary)]">View, register, edit, or check official academic status for enrolled students.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SavePdfButton
                    build={() => ({
                      filename: 'Students_Registry',
                      title: 'Student Registry',
                      subtitle: 'Enrolled students, programs and attendance',
                      headers: ['Student ID', 'Full Name', 'Gender', 'Program', 'Duration', 'Phone', 'Attendance', 'Fee Status', 'Status'],
                      rows: filteredStudents.map(s => [s.id, s.name, s.gender, s.course, s.duration, s.phone, `${s.attendance}%`, s.feeStatus, s.status]),
                    })}
                  />
                  <button
                    onClick={() => exportToCSV('Students_Registry', ['ID', 'Name', 'Gender', 'Course', 'Status', 'Phone', 'Attendance'], filteredStudents.map(s => [s.id, s.name, s.gender, s.course, s.status, s.phone, `${s.attendance}%`]))}
                    className="px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[var(--text-primary)] font-bold text-xs flex items-center space-x-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    onClick={() => setAddStudentModalOpen(true)}
                    className="px-4 py-2 rounded-md bg-gold text-black font-bold text-xs flex items-center space-x-1.5 hover:bg-gold-light"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Student</span>
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="bg-[var(--bg-panel)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                      <th className="p-3.5">Student ID</th>
                      <th className="p-3.5">Full Name</th>
                      <th className="p-3.5">Course Program</th>
                      <th className="p-3.5">Duration</th>
                      <th className="p-3.5">Attendance</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredStudents.map(s => (
                      <tr
                        key={s.id}
                        onClick={() => setDetailStudentId(s.id)}
                        onKeyDown={e => {
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            setDetailStudentId(s.id);
                          }
                        }}
                        tabIndex={0}
                        title="Click to view student details"
                        aria-label={`${s.name}, view details`}
                        className={`group cursor-pointer hover:bg-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${detailStudentId === s.id ? 'bg-gold/10' : ''}`}
                      >
                        <td className="p-3.5 font-mono text-gold-ink font-bold">{s.id}</td>
                        <td className="p-3.5">
                          <span className="font-semibold text-[var(--text-primary)] group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors">
                            {s.name}
                          </span>
                        </td>
                        <td className="p-3.5 text-[var(--text-secondary)]">{s.course}</td>
                        <td className="p-3.5 text-[var(--text-secondary)] font-mono">{s.duration}</td>
                        <td className="p-3.5 font-mono">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${s.attendance < 75 ? 'bg-red-500/20 text-danger' : 'bg-emerald-500/20 text-success'}`}>
                            {s.attendance}%
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-hover text-[var(--text-primary)] text-[10px] font-bold">
                            {s.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right space-x-2 cursor-default whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => openTranscript(s)}
                            className="px-2.5 py-1 rounded-lg bg-hover text-xs font-semibold hover:bg-hover-strong text-gold-ink"
                            title="Generate Academic Transcript"
                          >
                            Transcript
                          </button>
                          <button
                            onClick={() => handleDeleteStudent(s.id)}
                            className="p-1 rounded-lg hover:bg-red-500/20 text-danger"
                            title="Delete Student"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>)}
            </div>
          )}

          {/* TAB 3: ADMISSIONS */}
          {activeTab === 'admissions' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Online Application & Payment Verification</h2>
                  <p className="text-xs text-[var(--text-secondary)]">Review pending admissions, verify uploaded receipt screenshots, and assign registration numbers.</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                <LayoutToggle value={admissionsLayout} onChange={setAdmissionsLayout} />
                <SavePdfButton
                  compact
                  build={() => ({
                    filename: `Admissions_${admissionsFilter === 'Pending Approval' ? 'Pending' : admissionsFilter === 'Rejected' ? 'Rejected' : 'Approved'}`,
                    title: `Online Applications · ${admissionsFilter === 'Pending Approval' ? 'Pending' : admissionsFilter === 'Rejected' ? 'Rejected' : 'Approved'}`,
                    subtitle: 'Enrollment applications and payment verification',
                    headers: ['Application', 'Applicant', 'Phone', 'Email', 'Program', 'Duration', 'Paid via', 'Applied', 'Status', 'Student ID'],
                    rows: filteredApplications.map(a => [a.id, a.name, a.phone, a.email, a.program, a.duration, a.paymentMethod, a.date, a.status, a.studentId]),
                  })}
                />
                <button
                  onClick={() => { if (liveMode) void loadFromServer(); }}
                  disabled={!liveMode || sync.state === 'loading'}
                  title={liveMode ? 'Load the latest applications' : 'Sign in with your admin account to load real applications'}
                  className="flex items-center gap-2 px-4 py-2 rounded-md bg-gold text-black text-xs font-bold hover:brightness-110 transition-all disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sync.state === 'loading' ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh Applications</span>
                </button>
                </div>
              </div>

              <SyncBanner />
              {admissionsNotice && (
                <div role="status" className={`flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold border ${
                  admissionsNotice.tone === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-success' : 'bg-red-500/10 border-red-500/30 text-danger'
                }`}>
                  {admissionsNotice.tone === 'ok' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertIcon className="w-4 h-4 shrink-0" />}
                  {admissionsNotice.text}
                </div>
              )}
              {liveMode && sync.state !== 'error' && applications.length === 0 && (
                <div className="p-8 rounded-lg border border-dashed border-[var(--border-default)] text-center text-xs text-[var(--text-muted)]">
                  {sync.state === 'loading' ? 'Loading applications…' : 'No applications yet. New ones from the Enrollment Application appear here.'}
                </div>
              )}

              {/* Status tabs */}
              <div role="tablist" aria-label="Application status" className="flex gap-1 p-1 rounded-md bg-[var(--bg-panel)] border border-[var(--border-default)] w-full sm:w-fit overflow-x-auto">
                {([
                  { key: 'Pending Approval' as const, label: 'Pending', icon: <Clock className="w-3.5 h-3.5" />, tone: 'bg-amber-500/20 text-warning' },
                  { key: 'Approved & Registered' as const, label: 'Approved', icon: <CheckCircle className="w-3.5 h-3.5" />, tone: 'bg-emerald-500/20 text-success' },
                  { key: 'Rejected' as const, label: 'Rejected', icon: <XCircle className="w-3.5 h-3.5" />, tone: 'bg-red-500/20 text-danger' },
                ]).map(tab => {
                  const active = admissionsFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={active}
                      onClick={() => setAdmissionsFilter(tab.key)}
                      className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-md text-xs font-bold whitespace-nowrap transition-all ${
                        active ? 'bg-gold text-black shadow-md shadow-gold/20' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-hover'
                      }`}
                    >
                      {tab.icon}
                      {tab.label}
                      <span className={`px-1.5 py-px rounded-full text-[10px] font-mono ${active ? 'bg-black/15 text-black' : tab.tone}`}>
                        {admissionCounts[tab.key]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {applications.length > 0 && filteredApplications.length === 0 && (
                <div className="p-8 rounded-lg border border-dashed border-[var(--border-default)] text-center text-xs text-[var(--text-muted)]">
                  {admissionsFilter === 'Pending Approval' ? 'No applications are waiting for review.'
                    : admissionsFilter === 'Approved & Registered' ? 'No approved applications yet.'
                    : 'No rejected applications.'}
                </div>
              )}

              {admissionsLayout === 'table' && filteredApplications.length > 0 && (
                <div className="bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                        <th className="p-3.5">Application</th>
                        <th className="p-3.5">Applicant</th>
                        <th className="p-3.5">Program</th>
                        <th className="p-3.5 hidden xl:table-cell">Applied</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredApplications.map(app => (
                        <tr
                          key={app.id}
                          onClick={() => openReceipt(app)}
                          onKeyDown={e => {
                            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              openReceipt(app);
                            }
                          }}
                          tabIndex={0}
                          title="Click to view the payment receipt"
                          aria-label={`${app.name}, view payment receipt`}
                          className={`group cursor-pointer hover:bg-hover transition-colors align-top focus-visible:outline-2 focus-visible:-outline-offset-2 ${receiptAppId === app.id ? 'bg-gold/10' : ''}`}
                        >
                          <td className="p-3.5 font-mono text-gold-ink font-bold whitespace-nowrap">{app.id}</td>
                          <td className="p-3.5">
                            <span className="font-semibold text-[var(--text-primary)] group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors">
                              {app.name}
                            </span>
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{app.phone}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{app.email}</div>
                          </td>
                          <td className="p-3.5">
                            <div className="text-[var(--text-primary)] min-w-[9rem]">{app.program}</div>
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{app.shift} · {app.duration}</div>
                          </td>
                          <td className="p-3.5 text-[var(--text-secondary)] font-mono whitespace-nowrap hidden xl:table-cell">{app.date}</td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                              app.status === 'Approved & Registered'
                                ? 'bg-emerald-500/20 text-success'
                                : app.status === 'Rejected'
                                ? 'bg-red-500/20 text-danger'
                                : 'bg-amber-500/20 text-warning'
                            }`}>
                              {app.status}
                            </span>
                            {app.status === 'Rejected' && (app as any).rejectionReason && (
                              <div className="text-[11px] text-danger mt-1.5 max-w-[14rem]" title={(app as any).rejectionReason}>
                                {(app as any).rejectionReason}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 cursor-default" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openReceipt(app)}
                                title={viewedReceipts.has(app.id) ? 'Receipt checked. View again' : 'View payment screenshot'}
                                aria-label="Receipt"
                                className={`px-2.5 py-1.5 rounded-lg hover:bg-hover border font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                                  viewedReceipts.has(app.id)
                                    ? 'bg-[var(--bg-glass)] border-emerald-500/30 text-success'
                                    : app.status === 'Pending Approval'
                                    ? 'bg-gold/10 border-gold/50 text-gold-ink ring-2 ring-gold/25'
                                    : 'bg-[var(--bg-glass)] border-[var(--border-default)] text-gold-ink'
                                }`}
                              >
                                {viewedReceipts.has(app.id) ? <CheckCircle className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                <span className="hidden xl:inline">Receipt</span>
                              </button>
                              {app.status === 'Pending Approval' && (
                                <>
                                  <button
                                    onClick={() => handleApproveApplication(app.id)}
                                    disabled={!viewedReceipts.has(app.id)}
                                    title={viewedReceipts.has(app.id) ? 'Approve application' : 'View the receipt first'}
                                    aria-label="Approve"
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 enabled:hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <CheckCircle className="w-3.5 h-3.5" />
                                    <span className="hidden xl:inline">Approve</span>
                                  </button>
                                  <button
                                    onClick={() => handleRejectApplication(app.id)}
                                    disabled={!viewedReceipts.has(app.id)}
                                    title={viewedReceipts.has(app.id) ? 'Reject application' : 'View the receipt first'}
                                    aria-label="Reject"
                                    className="px-2.5 py-1.5 rounded-lg bg-red-600/80 enabled:hover:bg-red-600 text-white font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span className="hidden xl:inline">Reject</span>
                                  </button>
                                </>
                              )}
                              {app.status !== 'Pending Approval' && (
                                <button
                                  onClick={() => void handleRestoreApplication(app.id)}
                                  title="Restore to Pending (under review)" aria-label="Restore"
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span className="hidden xl:inline">Restore</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {admissionsLayout === 'cards' && filteredApplications.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredApplications.map((app) => (
                  <div key={app.id} className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-[10px] text-gold-ink font-bold">{app.id}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          app.status === 'Approved & Registered' 
                            ? 'bg-emerald-500/20 text-success' 
                            : app.status === 'Rejected'
                            ? 'bg-red-500/20 text-danger'
                            : 'bg-amber-500/20 text-warning'
                        }`}>
                          {app.status}
                        </span>
                      </div>

                      <h3 className="text-base font-bold">
                        <button
                          onClick={() => openReceipt(app)}
                          title="View payment receipt"
                          className="text-[var(--text-primary)] hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 hover:decoration-gold text-left transition-colors"
                        >
                          {app.name}
                        </button>
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">{app.phone} • {app.email}</p>

                      <div className="mt-3 p-3 rounded-md bg-inset text-xs space-y-1 font-mono">
                        <div><span className="text-[var(--text-muted)]">Program:</span> {app.program}</div>
                        <div><span className="text-[var(--text-muted)]">Shift:</span> {app.shift} ({app.duration})</div>
                        <div><span className="text-[var(--text-muted)]">Applied:</span> {app.date}</div>
                      </div>

                      {app.status === 'Rejected' && (app as any).rejectionReason && (
                        <div className="mt-2 p-2 rounded-md bg-red-500/10 border border-red-500/25">
                          <div className="text-[10px] font-bold text-danger uppercase mb-1">Rejection Reason:</div>
                          <div className="text-xs text-danger">{(app as any).rejectionReason}</div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <button
                        onClick={() => openReceipt(app)}
                        className={`w-full py-2 rounded-md hover:bg-hover text-xs font-semibold flex items-center justify-center space-x-1 border ${
                          viewedReceipts.has(app.id)
                            ? 'bg-[var(--bg-glass)] border-emerald-500/30 text-success'
                            : app.status === 'Pending Approval'
                            ? 'bg-gold/10 border-gold/50 text-gold-ink ring-2 ring-gold/25'
                            : 'bg-[var(--bg-glass)] border-[var(--border-default)] text-gold-ink'
                        }`}
                      >
                        {viewedReceipts.has(app.id) ? <CheckCircle className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{viewedReceipts.has(app.id) ? 'Payment Screenshot Checked' : 'View Payment Screenshot'}</span>
                      </button>

                      {app.status === 'Pending Approval' && !viewedReceipts.has(app.id) && (
                        <p className="text-[11px] text-[var(--text-muted)] text-center">View the payment screenshot to approve or reject.</p>
                      )}

                      {app.status === 'Pending Approval' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApproveApplication(app.id)}
                            disabled={!viewedReceipts.has(app.id)}
                            title={viewedReceipts.has(app.id) ? 'Approve application' : 'View the receipt first'}
                                    aria-label="Approve"
                            className="flex-1 py-2 rounded-md bg-emerald-600 enabled:hover:bg-emerald-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Approve</span>
                          </button>
                          <button
                            onClick={() => handleRejectApplication(app.id)}
                            disabled={!viewedReceipts.has(app.id)}
                            title={viewedReceipts.has(app.id) ? 'Reject application' : 'View the receipt first'}
                                    aria-label="Reject"
                            className="flex-1 py-2 rounded-md bg-red-600/80 enabled:hover:bg-red-600 text-white font-bold text-xs transition-all flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Reject</span>
                          </button>
                        </div>
                      )}

                      {app.status === 'Approved & Registered' && (
                        <div className="flex items-center justify-center gap-1.5 py-1 text-success text-xs font-semibold">
                          <CheckCircle className="w-4 h-4" />
                          <span>Approved & Registered</span>
                        </div>
                      )}

                      {app.status !== 'Pending Approval' && (
                        <button
                          onClick={() => void handleRestoreApplication(app.id)}
                          title="Restore to Pending (under review)" aria-label="Restore"
                          className="w-full py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore to Pending
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              )}

            </div>
          )}

          {/* TAB 4: PROGRAMS */}
          {activeTab === 'programs' && (
            <ProgramsPanel instructorNames={instructors.map(i => i.name)} />
          )}

          {/* TAB 5: INSTRUCTORS */}
          {activeTab === 'instructors' && (
            <div className="space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Instructor Faculty Roster</h2>
                  <p className="text-xs text-[var(--text-secondary)]">Assigned beauty professionals and master trainers.</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <LayoutToggle value={instructorsLayout} onChange={setInstructorsLayout} />
                  <SavePdfButton
                    compact
                    build={() => ({
                      filename: 'Instructor_Roster',
                      title: 'Instructor Faculty Roster',
                      subtitle: 'Assigned beauty professionals and master trainers',
                      headers: ['ID', 'Instructor', 'Teaches', 'Experience', 'Students', 'Rating', 'Phone', 'Status'],
                      rows: instructors.map(i => [i.id, i.name, (i.subjects?.length ? i.subjects.join(', ') : i.course), i.experience, i.activeStudents, i.rating, i.phone, i.status]),
                    })}
                  />
                  <button
                    onClick={() => { setAddInstructorError(''); setAddInstructorModalOpen(true); }}
                    className="px-4 py-2 rounded-md bg-gold text-black font-bold text-xs flex items-center space-x-1.5 hover:bg-gold-light transition-all shadow"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Instructor</span>
                  </button>
                </div>
              </div>

              {/* Stats bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard label="Instructors" value={instructors.length} icon={<Users />} tone="gold" hint="On the roster" hintTone="neutral" />
                <StatCard label="Active" value={instructors.filter(i => i.status === 'Active').length} icon={<UserCheck />} tone="success" hint="Teaching this term" hintTone="neutral" />
                <StatCard label="Students Taught" value={instructors.reduce((s, i) => s + i.activeStudents, 0)} icon={<BookOpen />} tone="info" hint="Across all instructors" hintTone="neutral" />
              </div>

              {/* Instructor table */}
              {instructorsLayout === 'table' && (
                <div className="bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                        <th className="p-3.5">Instructor</th>
                        <th className="p-3.5">Teaches</th>
                        <th className="p-3.5 hidden xl:table-cell">Experience</th>
                        <th className="p-3.5">Students</th>
                        <th className="p-3.5 hidden xl:table-cell">Phone</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {instructors.map(ins => (
                        <tr
                          key={ins.id}
                          onClick={() => setDetailInstructorId(ins.id)}
                          onKeyDown={e => {
                            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              setDetailInstructorId(ins.id);
                            }
                          }}
                          tabIndex={0}
                          title="Click to view instructor details"
                          aria-label={`${ins.name}, view details`}
                          className={`group cursor-pointer hover:bg-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${detailInstructorId === ins.id ? 'bg-gold/10' : ''}`}
                        >
                          <td className="p-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-md bg-gold text-black font-bold flex items-center justify-center text-sm font-serif shrink-0">
                                {ins.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                                  <span className="group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors">{ins.name}</span>
                                </div>
                                <div className="text-[10px] font-mono text-[var(--text-muted)]">{ins.id}</div>
                                <AccountBadge account={ins.account} />
                              </div>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="flex flex-wrap gap-1 max-w-[16rem]">
                              {(ins.subjects ?? [ins.course]).map((subj: string, si: number) => (
                                <span key={si} className="px-2 py-0.5 rounded-full bg-gold/15 text-gold-ink text-[10px] font-bold border border-gold/25 whitespace-nowrap">
                                  {subj}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-3.5 font-mono text-[var(--text-secondary)] whitespace-nowrap hidden xl:table-cell">{ins.experience}</td>
                          <td className="p-3.5 font-mono font-bold text-[var(--text-primary)]">{ins.activeStudents}</td>
                          <td className="p-3.5 font-mono text-[var(--text-secondary)] whitespace-nowrap hidden xl:table-cell">{ins.phone}</td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                              ins.status === 'Active'
                                ? 'bg-emerald-500/15 text-success border border-emerald-500/30'
                                : 'bg-red-500/15 text-danger border border-red-500/30'
                            }`}>
                              {ins.status}
                            </span>
                          </td>
                          <td className="p-3.5 cursor-default" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              {liveMode && (
                                <button
                                  onClick={() => void handleSendInvite(ins)}
                                  disabled={inviteBusyId === ins.id}
                                  title={ins.account === 'active' ? 'New sign-in link (e.g. forgotten password)' : 'Get the sign-in link to send'}
                                  aria-label="Sign-in link"
                                  className="px-2.5 py-1.5 rounded-lg bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                                >
                                  {inviteBusyId === ins.id ? <LoaderIcon className="w-3 h-3 animate-spin" /> : <KeyRound className="w-3 h-3" />} <span className="hidden xl:inline">Sign-in link</span>
                                </button>
                              )}
                              <button
                                onClick={() => startEditInstructor(ins)}
                                title="Edit" aria-label="Edit"
                                className="px-2.5 py-1.5 rounded-lg bg-gold/10 hover:bg-gold/20 text-gold-ink font-bold inline-flex items-center gap-1 border border-gold/20 whitespace-nowrap"
                              >
                                <Edit className="w-3 h-3" /> <span className="hidden xl:inline">Edit</span>
                              </button>
                              <button
                                onClick={() => setConfirmTarget({ id: ins.id, type: 'instructor', label: ins.name })}
                                title="Remove" aria-label="Remove"
                                className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-danger font-bold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Trash2 className="w-3 h-3" /> <span className="hidden xl:inline">Remove</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Instructor cards */}
              {instructorsLayout === 'cards' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {instructors.map(ins => (
                  <motion.div
                    key={ins.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] hover:border-gold/40 hover:-translate-y-0.5 transition-all duration-300 space-y-4"
                  >
                    {/* Avatar + status */}
                    <div className="flex items-start justify-between">
                      <div className="w-12 h-12 rounded-md bg-gradient-to-br from-gold to-gold text-black font-bold flex items-center justify-center text-lg font-serif shadow">
                        {ins.name.charAt(0)}
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                        ins.status === 'Active'
                          ? 'bg-emerald-500/15 text-success border border-emerald-500/30'
                          : 'bg-red-500/15 text-danger border border-red-500/30'
                      }`}>
                        {ins.status}
                      </span>
                    </div>

                    {/* Name + ID */}
                    <div>
                      <h3 className="text-sm font-bold text-[var(--text-primary)] leading-tight">{ins.name}</h3>
                      <p className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">{ins.id}</p>
                      <div className="mt-1"><AccountBadge account={ins.account} /></div>
                    </div>

                    {/* Subjects taught */}
                    <div>
                      <p className="text-[10px] font-mono text-[var(--text-muted)] uppercase mb-1.5">Teaches</p>
                      <div className="flex flex-wrap gap-1">
                        {(ins.subjects ?? [ins.course]).map((subj: string, si: number) => (
                          <span key={si} className="px-2 py-0.5 rounded-full bg-gold/15 text-gold-ink text-[10px] font-bold border border-gold/25">
                            {subj}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Stats row */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-[var(--text-secondary)]">
                      <div className="p-2 rounded-md bg-inset text-center">
                        <div className="font-bold text-[var(--text-primary)]">{ins.experience}</div>
                        <div className="text-[9px] uppercase">Experience</div>
                      </div>
                      <div className="p-2 rounded-md bg-inset text-center">
                        <div className="font-bold text-[var(--text-primary)]">{ins.activeStudents}</div>
                        <div className="text-[9px] uppercase">Students</div>
                      </div>
                    </div>

                    {/* Phone */}
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <Phone className="w-3 h-3 text-gold-ink" />
                      <span className="font-mono">{ins.phone}</span>
                    </div>

                    {liveMode && (
                      <button
                        onClick={() => void handleSendInvite(ins)}
                        disabled={inviteBusyId === ins.id}
                        className="w-full py-1.5 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] text-[11px] font-bold flex items-center justify-center gap-1 transition-all disabled:opacity-50"
                      >
                        {inviteBusyId === ins.id ? <LoaderIcon className="w-3 h-3 animate-spin" /> : <KeyRound className="w-3 h-3" />}
                        {ins.account === 'active' ? 'New sign-in link' : 'Sign-in link'}
                      </button>
                    )}

                    {/* Edit + Delete buttons */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => startEditInstructor(ins)}
                        className="flex-1 py-1.5 rounded-md bg-gold/10 hover:bg-gold/20 text-gold-ink text-[11px] font-bold flex items-center justify-center gap-1 transition-all border border-gold/20"
                      >
                        <Edit className="w-3 h-3" /> Edit
                      </button>
                      <button
                        onClick={() => setConfirmTarget({ id: ins.id, type: 'instructor', label: ins.name })}
                        className="flex-1 py-1.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger text-[11px] font-bold flex items-center justify-center gap-1 transition-all"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
              )}
            </div>
          )}

          {/* TAB 6: ATTENDANCE */}
          {activeTab === 'attendance' && (
            <div className="space-y-6">
              {/* Institute-wide QR check-in (one code, GPS-verified) */}
              {liveMode && <AdminQrAttendancePanel />}
              {/* GitHub-Style Attendance Heatmap Component */}
              <AttendanceHeatmap
                currentLang={currentLang}
                themeMode={themeMode}
                isEmbedded={true}
                role="admin"
              />
            </div>
          )}

          {/* TAB 8: CERTIFICATES */}
          {activeTab === 'certificates' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">
                    {certView === 'certificates' ? 'Certificates' : 'Transcripts'}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {certView === 'certificates'
                      ? 'Issue and print accredited certificates for completed programs.'
                      : 'View and print each student\'s academic transcript and practical assessment report.'}
                  </p>
                </div>
              </div>

              {/* Top tabs: Certificates | Transcripts, with a Cards | Table switch */}
              <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-b border-[var(--border-default)]">
              <div role="tablist" aria-label="Certificates and transcripts" className="flex flex-wrap gap-1">
                {([
                  { id: 'certificates', label: 'Certificates', icon: <Award className="w-3.5 h-3.5" />, count: certificates.length },
                  { id: 'transcripts', label: 'Transcripts', icon: <FileText className="w-3.5 h-3.5" />, count: students.length },
                ] as const).map(t => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={certView === t.id}
                    onClick={() => setCertView(t.id)}
                    className={`-mb-px flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                      certView === t.id
                        ? 'border-gold text-gold-ink'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.icon}
                    {t.label}
                    <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${certView === t.id ? 'bg-gold/15 text-gold-ink' : 'bg-hover'}`}>
                      {t.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pb-2">
              <SavePdfButton
                compact
                build={() => certView === 'certificates' ? {
                  filename: 'Certificates_Register',
                  title: 'Certificates Register',
                  subtitle: 'Accredited certificates issued for completed programs',
                  headers: ['Certificate No.', 'Student', 'Program', 'Issued', 'Grade', 'Status'],
                  rows: certificates.map(c => [c.certNo, c.studentName, c.program, c.issueDate, c.grade, c.status]),
                } : {
                  filename: 'Transcripts_List',
                  title: 'Student Transcripts',
                  subtitle: 'Attendance and competency for every student',
                  headers: ['Student ID', 'Full Name', 'Program', 'Duration', 'Attendance', 'Competency'],
                  rows: students.map(s => [s.id, s.name, s.course, s.duration, `${s.attendance}%`, s.competency]),
                }}
              />
              <LayoutToggle value={certLayout} onChange={setCertLayout} />
              </div>
              </div>

              {certView === 'transcripts' && certLayout === 'table' && (
                <div className="bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                        <th className="p-3.5">Student ID</th>
                        <th className="p-3.5">Full Name</th>
                        <th className="p-3.5">Program</th>
                        <th className="p-3.5">Duration</th>
                        <th className="p-3.5">Attendance</th>
                        <th className="p-3.5">Competency</th>
                        <th className="p-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {students.map(s => (
                        <tr
                          key={s.id}
                          onClick={() => setDetailStudentId(s.id)}
                          onKeyDown={e => {
                            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              setDetailStudentId(s.id);
                            }
                          }}
                          tabIndex={0}
                          title="Click to view student details"
                          aria-label={`${s.name}, view details`}
                          className={`group cursor-pointer hover:bg-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${detailStudentId === s.id ? 'bg-gold/10' : ''}`}
                        >
                          <td className="p-3.5 font-mono text-gold-ink font-bold">{s.id}</td>
                          <td className="p-3.5 font-semibold text-[var(--text-primary)]"><span className="group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors">{s.name}</span></td>
                          <td className="p-3.5 text-[var(--text-secondary)]">{s.course}</td>
                          <td className="p-3.5 text-[var(--text-secondary)] font-mono">{s.duration}</td>
                          <td className="p-3.5 font-mono">
                            <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${s.attendance < 75 ? 'bg-red-500/20 text-danger' : 'bg-emerald-500/20 text-success'}`}>
                              {s.attendance}%
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold-ink text-[10px] font-bold whitespace-nowrap">{s.competency}</span>
                          </td>
                          <td className="p-3.5 text-right cursor-default" onClick={e => e.stopPropagation()}>
                            <button
                              onClick={() => openTranscript(s)}
                              className="px-3 py-1.5 rounded-lg bg-gold text-black text-xs font-bold hover:bg-gold-light inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {certView === 'transcripts' && certLayout === 'cards' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {students.map(s => (
                    <div key={s.id} className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] hover:border-gold/40 transition-all duration-300 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-gold-ink font-bold">{s.id}</span>
                        <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold-ink text-[10px] font-bold">{s.competency}</span>
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-[var(--text-primary)]">{s.name}</h3>
                        <p className="text-xs text-[var(--text-secondary)]">{s.course}</p>
                      </div>

                      <div className="p-2.5 rounded-md bg-inset text-[11px] font-mono text-[var(--text-secondary)]">
                        <div>Duration: {s.duration}</div>
                        <div>
                          Attendance:{' '}
                          <span className={s.attendance >= 75 ? 'text-success font-bold' : 'text-danger font-bold'}>{s.attendance}%</span>
                        </div>
                      </div>

                      <button
                        onClick={() => openTranscript(s)}
                        className="w-full py-2 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light flex items-center justify-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        View & Print Transcript
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {certView === 'certificates' && certLayout === 'table' && (
                <div className="bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                        <th className="p-3.5">Certificate No.</th>
                        <th className="p-3.5">Student</th>
                        <th className="p-3.5">Program</th>
                        <th className="p-3.5">Issued</th>
                        <th className="p-3.5">Grade</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {certificates.map(c => (
                        <tr
                          key={c.certNo}
                          onClick={() => setDetailCertNo(c.certNo)}
                          onKeyDown={e => {
                            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              setDetailCertNo(c.certNo);
                            }
                          }}
                          tabIndex={0}
                          title="Click to view certificate details"
                          aria-label={`Certificate ${c.certNo} for ${c.studentName}, view details`}
                          className={`group cursor-pointer hover:bg-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${detailCertNo === c.certNo ? 'bg-gold/10' : ''}`}
                        >
                          <td className="p-3.5 font-mono text-gold-ink font-bold whitespace-nowrap">{c.certNo}</td>
                          <td className="p-3.5 font-semibold text-[var(--text-primary)]"><span className="group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors">{c.studentName}</span></td>
                          <td className="p-3.5 text-[var(--text-secondary)]">{c.program}</td>
                          <td className="p-3.5 text-[var(--text-secondary)] font-mono whitespace-nowrap">{c.issueDate}</td>
                          <td className="p-3.5 font-semibold text-[var(--text-primary)]">{c.grade}</td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-success text-[10px] font-bold">{c.status}</span>
                          </td>
                          <td className="p-3.5 text-right cursor-default" onClick={e => e.stopPropagation()}>
                            <button
                              onClick={() => setSelectedCertPrint(c)}
                              className="px-3 py-1.5 rounded-lg bg-gold text-black text-xs font-bold hover:bg-gold-light inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Award className="w-3.5 h-3.5" />
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {certView === 'certificates' && certLayout === 'cards' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {certificates.map(c => (
                  <div key={c.certNo} className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-gold/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-gold-ink font-bold">{c.certNo}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-success text-[10px] font-bold">{c.status}</span>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">{c.studentName}</h3>
                      <p className="text-xs text-[var(--text-secondary)]">{c.program}</p>
                    </div>

                    <div className="p-2.5 rounded-md bg-inset text-[11px] font-mono text-[var(--text-secondary)]">
                      <div>Issued Date: {c.issueDate}</div>
                      <div>Grade: {c.grade}</div>
                    </div>

                    <button
                      onClick={() => setSelectedCertPrint(c)}
                      className="w-full py-2 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light"
                    >
                      View & Print Certificate
                    </button>
                  </div>
                ))}
              </div>
              )}
            </div>
          )}

          {/* TAB 9: FEES — monthly payment plans per program, receipts, students' months */}
          {activeTab === 'fees' && <FeesPanel />}

          {/* TAB: FINANCE */}
          {activeTab === 'finance' && (
            <FinanceDashboard
              currentLang={currentLang}
              currentUserName={currentUser?.fullName || 'Admin'}
              instructors={instructors}
              students={students}
              instructorArrangements={instructorArrangements}
              instructorPaymentSchedules={instructorPaymentSchedules}
              instructorPaymentRecords={instructorPaymentRecords}
              onCreateInstructorPayment={handleCreateInstructorPayment}
              onConfirmInstructorPayment={handleConfirmInstructorPayment}
              onCancelInstructorPayment={handleCancelInstructorPayment}
              studentMonthlyPayments={studentMonthlyPayments}
              onCreateStudentPayment={handleCreateStudentPayment}
              onApproveStudentPayment={handleApproveStudentPayment}
              onRejectStudentPayment={handleRejectStudentPayment}
              incomeEntries={incomeEntries}
              onAddIncome={handleAddIncome}
              expenseEntries={expenseEntries}
              onAddExpense={handleAddExpense}
            />
          )}

          {/* TAB: NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <NotificationsPanel onNavigate={tab => setActiveTab(tab as AdminTab)} />
          )}

          {/* TAB: SETTINGS */}
          {activeTab === 'settings' && (
            <div className="max-w-4xl mx-auto space-y-6">
              {/* Phone + email used to sign in (saved to the server) */}
              <AccountSettingsCard />

              {/* Profile Settings Card */}
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-6">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-4">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
                      <UserCog className="w-5 h-5 text-gold-ink" />
                      Administrator Profile
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">View your account information</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Full Name</label>
                    <input type="text" readOnly value={currentUser?.fullName || 'System Administrator'} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Role</label>
                    <input type="text" readOnly value={currentUser?.role || 'Super Admin'} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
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
                      <AlertTriangle className="w-4 h-4 text-info shrink-0 mt-0.5" />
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
                          <CheckCircle className="w-3.5 h-3.5 animate-pulse" />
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

          {/* TAB: TRASH / DELETED ITEMS */}
          {activeTab === 'trash' && (
            <div className="space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
                    <Trash2 className="w-5 h-5 text-danger" />
                    Trash
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Deleted items are kept here. Restore them or permanently remove them.
                  </p>
                </div>
                {trashedItems.length > 0 && (
                  <button
                    onClick={() => {
                      setConfirmTarget({ id: '__all__', type: 'student', label: 'ALL items in Trash' });
                    }}
                    className="px-4 py-2 rounded-md bg-red-500/15 hover:bg-red-500/25 text-danger border border-red-500/30 font-bold text-xs flex items-center gap-1.5 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Empty Trash ({trashedItems.length})
                  </button>
                )}
              </div>

              {/* Empty state */}
              {trashedItems.length === 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col items-center justify-center py-24 gap-4 text-center"
                >
                  <div className="w-16 h-16 rounded-md bg-[var(--bg-glass)] border border-[var(--border-default)] flex items-center justify-center">
                    <Trash2 className="w-7 h-7 text-[var(--text-muted)]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">Trash is empty</p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Deleted instructors and students will appear here.</p>
                  </div>
                </motion.div>
              )}

              {/* Trash items list */}
              {trashedItems.length > 0 && (
                <div className="space-y-3">
                  {trashedItems.map(item => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      className="flex items-center gap-4 p-4 rounded-md bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] hover:border-red-500/20 transition-all"
                    >
                      {/* Type badge + avatar */}
                      <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 font-bold text-sm font-serif ${
                        item.type === 'instructor'
                          ? 'bg-amber-500/15 text-warning border border-amber-500/25'
                          : 'bg-blue-500/15 text-info border border-blue-500/25'
                      }`}>
                        {item.label.charAt(0)}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[var(--text-primary)] truncate">{item.label}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                            item.type === 'instructor'
                              ? 'bg-amber-500/15 text-warning'
                              : 'bg-blue-500/15 text-info'
                          }`}>
                            {item.type === 'instructor' ? 'Instructor' : 'Student'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">{item.meta}</p>
                        <p className="text-[10px] text-[var(--text-muted)] font-mono mt-0.5">
                          Deleted: {new Date(item.deletedAt).toLocaleString()}
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {/* Restore */}
                        <button
                          onClick={() => {
                            if (item.type === 'instructor') {
                              const ins = item.payload as InstructorRow;
                              if (liveMode) {
                                createInstructor({
                                  name: ins.name, phone: ins.phone, subjects: ins.subjects ?? [ins.course],
                                  experience: ins.experience && ins.experience !== '—' ? ins.experience : undefined, status: ins.status,
                                }).then(res => {
                                  setInstructors(prev => [...prev, toAdminInstructor(res.data)]);
                                  setShareInvite({ name: res.data.name, phone: res.data.phone, invite: res.invite, isNew: true });
                                }).catch(err => alert(err instanceof Error ? err.message : 'Could not restore the instructor.'));
                              } else {
                                setInstructors(prev => [...prev, ins]);
                              }
                            } else {
                              const st = item.payload as AdminStudent;
                              if (liveMode) {
                                createStudent({
                                  name: st.name, gender: st.gender, course: st.course, duration: st.duration,
                                  phone: st.phone || undefined, email: st.email || undefined, balance: parseBirr(st.balance),
                                  status: st.status, feeStatus: st.feeStatus, attendance: st.attendance,
                                }).then(created => setStudents(prev => [...prev, toAdminStudent(created)]))
                                  .catch(() => setStudents(prev => [...prev, st]));
                              } else {
                                setStudents(prev => [...prev, st]);
                              }
                            }
                            setTrashedItems(prev => prev.filter(t => t.id !== item.id));
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-success border border-emerald-500/25 text-[11px] font-bold transition-all"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Restore
                        </button>

                        {/* Permanent delete */}
                        <button
                          onClick={() => setTrashedItems(prev => prev.filter(t => t.id !== item.id))}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger border border-red-500/20 text-[11px] font-bold transition-all"
                          title="Permanently delete — cannot be undone"
                        >
                          <X className="w-3 h-3" />
                          Delete Forever
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}
            </>
          )}
        </main>
      </div>

      {/* PANEL: Certificate details (right side), opened by clicking a row in the Certificates table */}
      <AnimatePresence>
        {(() => {
          const cert = detailCertNo ? certificates.find(c => c.certNo === detailCertNo) : null;
          if (!cert) return null;
          const close = () => { setDetailCertNo(null); setCopiedLink(false); };
          const student = students.find(st => st.name === cert.studentName);
          const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
            <div className="flex justify-between gap-4">
              <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">{k}</span>
              <span className="text-[var(--text-primary)] font-medium text-right">{children}</span>
            </div>
          );
          return (
            <motion.div
              key="certificate-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
              onClick={close}
            >
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-label={`Certificate ${cert.certNo}`}
                className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
              >
                <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-md bg-gold/15 text-gold-ink flex items-center justify-center shrink-0">
                      <Award className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-gold-ink font-bold">{cert.certNo}</span>
                      <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">{cert.studentName}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-success text-[10px] font-bold">{cert.status}</span>
                    </div>
                  </div>
                  <button onClick={close} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Certificate</h4>
                    <div className="p-4 rounded-md bg-inset text-xs space-y-2">
                      <Row k="Program">{cert.program}</Row>
                      <Row k="Grade">{cert.grade}</Row>
                      <Row k="Issued">{cert.issueDate}</Row>
                    </div>
                  </section>

                  {cert.verificationUrl && (
                    <section className="space-y-2">
                      <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center gap-1.5">
                        <ShieldCheck className="w-3 h-3" /> Verification link
                      </h4>
                      <div className="flex items-center gap-2 p-2 pl-3 rounded-md bg-inset">
                        <span className="flex-1 min-w-0 truncate font-mono text-[11px] text-[var(--text-secondary)]" title={cert.verificationUrl}>{cert.verificationUrl}</span>
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(cert.verificationUrl).then(() => setCopiedLink(true)).catch(() => {});
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${copiedLink ? 'bg-emerald-500/15 text-success' : 'bg-hover hover:bg-hover-strong text-[var(--text-primary)]'}`}
                        >
                          {copiedLink ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">Employers can use this link to check the certificate is genuine.</p>
                    </section>
                  )}

                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Student record</h4>
                    {student ? (
                      <button
                        onClick={() => { close(); setDetailStudentId(student.id); }}
                        className="w-full text-left p-4 rounded-md bg-inset hover:bg-hover border border-transparent hover:border-gold/30 text-xs space-y-2 transition-all"
                      >
                        <Row k="Student ID"><span className="font-mono text-gold-ink">{student.id}</span></Row>
                        <Row k="Attendance">
                          <span className={student.attendance < 75 ? 'text-danger font-bold' : 'text-success font-bold'}>{student.attendance}%</span>
                        </Row>
                        <Row k="Competency">{student.competency}</Row>
                        <span className="block pt-1 text-[11px] font-semibold text-gold-ink">Open student details →</span>
                      </button>
                    ) : (
                      <p className="p-4 rounded-md bg-inset text-xs text-[var(--text-muted)]">No matching record in the current student list.</p>
                    )}
                  </section>
                </div>

                <div className="p-5 border-t border-[var(--border-default)] flex gap-2">
                  <button
                    onClick={() => { close(); setSelectedCertPrint(cert); }}
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5"
                  >
                    <Award className="w-4 h-4" /> View & Print Certificate
                  </button>
                  {student && (
                    <button
                      onClick={() => { close(); openTranscript(student); }}
                      className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <FileText className="w-4 h-4" /> Transcript
                    </button>
                  )}
                </div>
              </motion.aside>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* PANEL: Instructor details (right side), opened by clicking a row in the Instructors table */}
      <AnimatePresence>
        {(() => {
          const ins = detailInstructorId ? instructors.find(x => x.id === detailInstructorId) : null;
          if (!ins) return null;
          const close = () => setDetailInstructorId(null);
          const leads = allPrograms.filter(p => (p as Partial<ManagedProgram>).instructor === ins.name);
          return (
            <motion.div
              key="instructor-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
              onClick={close}
            >
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-label={`Details for ${ins.name}`}
                className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
              >
                <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-md bg-gold text-black font-bold flex items-center justify-center text-lg font-serif shrink-0">
                      {ins.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-gold-ink font-bold">{ins.id}</span>
                      <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">{ins.name}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                        ins.status === 'Active'
                          ? 'bg-emerald-500/15 text-success border border-emerald-500/30'
                          : 'bg-red-500/15 text-danger border border-red-500/30'
                      }`}>
                        {ins.status}
                      </span>
                    </div>
                  </div>
                  <button onClick={close} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <div className="grid grid-cols-3 gap-3">
                    <StatCard size="sm" label="Students" value={ins.activeStudents} icon={<Users />} tone="info" />
                    <StatCard size="sm" label="Experience" value={ins.experience} textValue icon={<Clock />} tone="gold" />
                    <StatCard size="sm" label="Rating" value={ins.rating != null ? ins.rating.toFixed(1) : '-'} icon={<Award />} tone="success" />
                  </div>

                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Teaches</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {(ins.subjects ?? [ins.course]).map((subj: string) => (
                        <span key={subj} className="px-2.5 py-1 rounded-full bg-gold/15 text-gold-ink text-[11px] font-bold border border-gold/25">{subj}</span>
                      ))}
                    </div>
                  </section>

                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Lead instructor for</h4>
                    {leads.length > 0 ? (
                      <ul className="p-4 rounded-md bg-inset text-xs space-y-1.5">
                        {leads.map(p => (
                          <li key={p.id} className="flex items-center justify-between gap-3">
                            <span className="text-[var(--text-primary)] font-medium">{p.name}{isHidden(p) && <span className="ml-1.5 text-[10px] font-normal text-[var(--text-muted)]">(hidden)</span>}</span>
                            <span className="px-2 py-0.5 rounded-full bg-gold/10 text-gold-ink font-mono text-[10px] font-bold uppercase whitespace-nowrap">{p.duration}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="p-4 rounded-md bg-inset text-xs text-[var(--text-muted)]">Not the lead instructor of any program.</p>
                    )}
                  </section>

                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Contact</h4>
                    <div className="p-4 rounded-md bg-inset text-xs space-y-2">
                      <div className="flex justify-between gap-4">
                        <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">Phone</span>
                        <a href={`tel:${ins.phone.replace(/\s+/g, '')}`} className="text-[var(--text-primary)] font-medium hover:text-gold-ink">{ins.phone}</a>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">Main course</span>
                        <span className="text-[var(--text-primary)] font-medium text-right">{ins.course}</span>
                      </div>
                    </div>
                  </section>
                </div>

                <div className="p-5 border-t border-[var(--border-default)] flex gap-2">
                  <button
                    onClick={() => { close(); startEditInstructor(ins); }}
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5"
                  >
                    <Edit className="w-4 h-4" /> Edit
                  </button>
                  <button
                    onClick={() => { close(); setConfirmTarget({ id: ins.id, type: 'instructor', label: ins.name }); }}
                    className="py-2.5 px-4 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" /> Remove
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* PANEL: Student details (right side), opened by clicking a row in the Students table */}
      <AnimatePresence>
        {(() => {
          const st = detailStudentId ? students.find(x => x.id === detailStudentId) : null;
          if (!st) return null;
          const close = () => setDetailStudentId(null);
          const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
            <div className="flex justify-between gap-4">
              <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">{k}</span>
              <span className="text-[var(--text-primary)] font-medium text-right break-all">{children}</span>
            </div>
          );
          return (
            <motion.div
              key="student-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
              onClick={close}
            >
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-label={`Details for ${st.name}`}
                className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
              >
                <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-md bg-gold text-black font-bold flex items-center justify-center text-lg font-serif shrink-0">
                      {st.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-gold-ink font-bold">{st.id}</span>
                      <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">{st.name}</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-hover text-[var(--text-primary)] text-[10px] font-bold">{st.status}</span>
                    </div>
                  </div>
                  <button onClick={close} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard
                      size="sm"
                      label="Attendance"
                      value={`${st.attendance}%`}
                      icon={<CalendarCheck />}
                      tone={st.attendance < 75 ? 'danger' : 'success'}
                      valueTone={st.attendance < 75 ? 'danger' : undefined}
                    />
                    <StatCard
                      size="sm"
                      label="Balance"
                      value={st.balance}
                      textValue
                      icon={<CreditCard />}
                      tone={st.feeStatus === 'Paid' ? 'success' : 'warning'}
                      hint={st.feeStatus}
                    />
                  </div>

                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Program</h4>
                    <div className="p-4 rounded-md bg-inset text-xs space-y-2">
                      <Row k="Course">{st.course}</Row>
                      <Row k="Duration">{st.duration}</Row>
                      <Row k="Competency">{st.competency}</Row>
                      <Row k="Registered">{st.regDate}</Row>
                    </div>
                  </section>

                  <section className="space-y-2">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Contact</h4>
                    <div className="p-4 rounded-md bg-inset text-xs space-y-2">
                      <Row k="Phone"><a href={`tel:${st.phone.replace(/\s+/g, '')}`} className="hover:text-gold-ink">{st.phone}</a></Row>
                      <Row k="Email"><a href={`mailto:${st.email}`} className="hover:text-gold-ink">{st.email}</a></Row>
                      <Row k="Gender">{st.gender}</Row>
                    </div>
                  </section>
                </div>

                <div className="p-5 border-t border-[var(--border-default)] flex gap-2">
                  <button
                    onClick={() => { close(); openTranscript(st); }}
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" /> Transcript
                  </button>
                  <button
                    onClick={() => { close(); handleDeleteStudent(st.id); }}
                    className="py-2.5 px-4 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* PANEL: Payment receipt (right side), opened from the applicant name or the Receipt button */}
      <AnimatePresence>
        {(() => {
          const app = receiptAppId ? applications.find(a => a.id === receiptAppId) : null;
          if (!app) return null;
          const pending = app.status === 'Pending Approval';
          const close = () => setReceiptAppId(null);
          return (
            <motion.div
              key="receipt-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
              onClick={close}
            >
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-label={`Payment receipt for ${app.name}`}
                className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
              >
                <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] text-gold-ink font-bold">{app.id}</span>
                    <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">{app.name}</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Payment receipt{app.paymentMethod ? ` · ${app.paymentMethod}` : ' (Telebirr / bank)'}
                    </p>
                  </div>
                  <button onClick={close} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {(() => {
                    const file = app.fromServer ? receiptFiles[app.id] : { url: app.paymentReceipt };
                    if (!file || (!file.url && !file.error)) {
                      return (
                        <div className="h-48 rounded-md bg-inset flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                          <LoaderIcon className="w-4 h-4 animate-spin" /> Loading receipt…
                        </div>
                      );
                    }
                    if (file.error || !file.url) {
                      return (
                        <div className="p-4 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-warning flex items-start gap-2">
                          <AlertIcon className="w-4 h-4 shrink-0 mt-px" />{file.error || 'No receipt.'}
                        </div>
                      );
                    }
                    if (file.isPdf) {
                      return (
                        <a href={file.url} target="_blank" rel="noopener noreferrer"
                          className="flex items-center justify-center gap-2 h-32 rounded-md bg-inset border border-[var(--border-default)] text-sm font-semibold text-gold-ink hover:border-gold/50">
                          <FileText className="w-5 h-5" /> Open the PDF receipt <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      );
                    }
                    return (
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open full size in a new tab"
                        className="group block relative rounded-md overflow-hidden border border-[var(--border-default)] bg-inset"
                      >
                        <img src={file.url} alt={`Payment receipt from ${app.name}`} className="w-full max-h-[55vh] object-contain" />
                        <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/60 text-white text-[10px] font-semibold inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <ExternalLink className="w-3 h-3" /> Full size
                        </span>
                      </a>
                    );
                  })()}

                  <div className="p-4 rounded-md bg-inset text-xs space-y-2">
                    {[
                      ['Status', app.status],
                      ['Program', app.program],
                      ['Shift', `${app.shift} · ${app.duration}`],
                      ['Applied', app.date],
                      ['Paid via', app.paymentMethod ?? '—'],
                      ...(app.studentId ? [['Student ID', app.studentId]] : []),
                      ['Phone', app.phone],
                      ['Email', app.email],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4">
                        <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">{k}</span>
                        <span className="text-[var(--text-primary)] font-medium text-right break-all">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {!pending && (
                  <div className="p-5 border-t border-[var(--border-default)]">
                    <button
                      onClick={() => { close(); void handleRestoreApplication(app.id); }}
                      className="w-full py-2.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" /> Restore to Pending
                    </button>
                  </div>
                )}
                {pending && (
                  <div className="p-5 border-t border-[var(--border-default)] space-y-2">
                    <p className="text-[11px] text-[var(--text-muted)] text-center">Does the payment look right?</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => { close(); handleApproveApplication(app.id); }}
                        className="flex-1 py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle className="w-4 h-4" /> Approve
                      </button>
                      <button
                        onClick={() => { close(); handleRejectApplication(app.id); }}
                        className="flex-1 py-2.5 rounded-md bg-red-600/80 hover:bg-red-600 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                    </div>
                  </div>
                )}
              </motion.aside>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* MODAL 2: Add New Student Modal */}
      <AnimatePresence>
        {addStudentModalOpen && (
          <div className="fixed inset-0 z-50 bg-overlay backdrop-blur-md flex items-center justify-end p-4">
            <motion.div
              initial={{ opacity: 0, x: '100%' }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-[var(--bg-panel)] border border-gold/40 rounded-lg p-6 max-w-md w-full space-y-4 h-full max-h-screen overflow-y-auto"
            >
            <div className="flex items-center justify-between text-[var(--text-primary)] border-b border-[var(--border-default)] pb-3">
              <h3 className="text-base font-bold font-serif">Register New Student</h3>
              <button onClick={() => setAddStudentModalOpen(false)} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={e => void handleAddStudentSubmit(e)} className="space-y-3 text-xs">
              {addStudentError && (
                <div role="alert" className="flex items-start gap-2 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-danger">
                  <AlertIcon className="w-4 h-4 shrink-0 mt-px" />{addStudentError}
                </div>
              )}
              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newStudent.name}
                  onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                  placeholder="e.g. Abebe Kebede"
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1">Gender</label>
                <select
                  value={newStudent.gender}
                  onChange={(e) => setNewStudent({ ...newStudent, gender: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1">Course Program</label>
                <select
                  value={newStudent.course || defaultCourse}
                  onChange={(e) => setNewStudent({ ...newStudent, course: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
                >
                  {allPrograms.map(p => <option key={p.id} value={p.name}>{p.name}{isHidden(p) ? ' (hidden)' : ''}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1">Duration</label>
                <select
                  value={newStudent.duration}
                  onChange={(e) => setNewStudent({ ...newStudent, duration: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
                >
                  <option value="3 Months">3 Months</option>
                  <option value="6 Months">6 Months</option>
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1">Phone Number</label>
                <PhoneInput
                  required
                  value={newStudent.phone}
                  onChange={phone => setNewStudent({ ...newStudent, phone })}
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold"
                />
              </div>

              <div className="pt-2 flex items-center space-x-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light"
                >
                  Confirm Registration
                </button>
                <button
                  type="button"
                  onClick={() => setAddStudentModalOpen(false)}
                  className="py-2.5 px-4 rounded-md bg-hover text-[var(--text-primary)] font-semibold text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </div>
        )}
      </AnimatePresence>

      {/* ── CONFIRM DELETE MODAL ── */}
      <AnimatePresence>
        {confirmTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 16, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-[var(--bg-panel)] border border-red-500/30 rounded-lg p-6 max-w-sm w-full shadow-2xl space-y-5"
            >
              {/* Icon + title */}
              <div className="flex flex-col items-center text-center gap-3">
                <div className="w-14 h-14 rounded-md bg-red-500/15 border border-red-500/30 flex items-center justify-center">
                  <AlertTriangle className="w-7 h-7 text-danger" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] font-serif">Are you sure?</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    You are about to remove{' '}
                    <span className="font-bold text-[var(--text-primary)]">{confirmTarget.label}</span>{' '}
                    from the {confirmTarget.type === 'instructor' ? 'instructor roster' : 'student list'}.
                  </p>
                  <p className="text-[10px] text-success mt-2 flex items-center justify-center gap-1">
                    <RefreshCw className="w-3 h-3" />
                    This item will be moved to Trash and can be restored.
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={handleConfirmDelete}
                  className="flex-1 py-2.5 rounded-md bg-red-500 hover:bg-red-600 text-white font-bold text-xs transition-all shadow"
                >
                  Yes, Delete
                </button>
                <button
                  onClick={() => setConfirmTarget(null)}
                  className="flex-1 py-2.5 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── APPROVE APPLICATION MODAL ── */}
      <AnimatePresence>
        {approveApplicationId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 16, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-[var(--bg-panel)] border border-emerald-500/30 rounded-lg p-6 max-w-md w-full shadow-2xl space-y-5"
            >
              {/* Icon + title */}
              <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-4">
                <div className="w-10 h-10 rounded-md bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <CheckCircle className="w-5 h-5 text-success" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] font-serif">Approve Application</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    This will register the student and mark the application as "Approved & Registered"
                  </p>
                </div>
              </div>

              {/* Info message */}
              <div className="p-3 rounded-md bg-emerald-500/10 border border-emerald-500/25">
                <p className="text-xs text-success leading-relaxed">
                  ✓ Student will be added to the system<br />
                  ✓ Registration fee will be logged in Finance<br />
                  ✓ Application status will change to "Approved & Registered"
                </p>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => void confirmApproveApplication()}
                  disabled={reviewBusy}
                  className="flex-1 py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all shadow flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {reviewBusy ? <LoaderIcon className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  Confirm Approval
                </button>
                <button
                  onClick={() => {
                    setApproveApplicationId(null);
                  }}
                  className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── REJECT APPLICATION MODAL ── */}
      <AnimatePresence>
        {rejectApplicationId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 16, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-[var(--bg-panel)] border border-red-500/30 rounded-lg p-6 max-w-md w-full shadow-2xl space-y-5"
            >
              {/* Icon + title */}
              <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-4">
                <div className="w-10 h-10 rounded-md bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5 text-danger" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] font-serif">Reject Application</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Please provide a reason for rejecting this application
                  </p>
                </div>
              </div>

              {/* Rejection reason input */}
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-2">
                  Rejection Reason
                </label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Screenshot is unclear, payment amount incorrect, duplicate submission..."
                  rows={4}
                  className="w-full p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-red-400 transition-all resize-none"
                  autoFocus
                />
                <p className="text-[10px] text-[var(--text-muted)] mt-1.5">
                  This reason will be shown to help the applicant understand the rejection.
                </p>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => void confirmRejectApplication()}
                  disabled={reviewBusy}
                  className="flex-1 py-2.5 rounded-md bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-all shadow flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  Confirm Rejection
                </button>
                <button
                  onClick={() => {
                    setRejectApplicationId(null);
                    setRejectionReason('');
                  }}
                  className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: Add New Instructor */}
      <AnimatePresence>
        {addInstructorModalOpen && (
          <div className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end">
            {/* Half-page panel from the right, the same as the record details panels. */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              role="dialog"
              aria-label="Add new instructor"
              className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl p-6 space-y-4 overflow-y-auto"
            >
            {/* Modal header */}
            <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-md bg-gold text-black flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold font-serif text-[var(--text-primary)]">Add New Instructor</h3>
                  <p className="text-[10px] text-[var(--text-muted)]">Fill in the details and select what they teach</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setAddInstructorModalOpen(false);
                  setNewInstructor({ name: '', phone: '', experience: '', subjects: [], status: 'Active', paymentAmount: '', paymentFrequency: 'Monthly', paymentStartDate: new Date().toISOString().slice(0, 10), firstPaymentDueDate: addMonths(new Date().toISOString().slice(0, 10), 1) });
                }}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={e => void handleAddInstructorSubmit(e)} className="space-y-4 text-xs">
              {liveMode && (
                <p className="flex items-start gap-2 p-3 rounded-md bg-gold/10 border border-gold/25 text-[var(--text-secondary)]">
                  <KeyRound className="w-4 h-4 text-gold-ink shrink-0" />
                  <span>After you add the instructor you get a one-time link to send them. They open it, create their own password, and then sign in with their phone number.</span>
                </p>
              )}
              {addInstructorError && (
                <div role="alert" className="flex items-start gap-2 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-danger">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> <span>{addInstructorError}</span>
                </div>
              )}

              {/* Full Name */}
              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                  Full Name <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newInstructor.name}
                  onChange={e => setNewInstructor({ ...newInstructor, name: e.target.value })}
                  placeholder="e.g. Selamawit Abera"
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                />
              </div>

              {/* Phone */}
              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                  Phone Number <span className="text-danger">*</span>
                </label>
                <PhoneInput
                  required
                  value={newInstructor.phone}
                  onChange={phone => setNewInstructor({ ...newInstructor, phone })}
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                />
              </div>

              {/* Experience */}
              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                  Years of Experience
                </label>
                <input
                  type="text"
                  value={newInstructor.experience}
                  onChange={e => setNewInstructor({ ...newInstructor, experience: e.target.value })}
                  placeholder="e.g. 5 Years"
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                />
              </div>

              {/* Subjects — checkbox grid */}
              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-2 uppercase tracking-wide text-[10px]">
                  Subjects / Programs They Teach <span className="text-danger">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PROGRAM_OPTIONS.map(prog => {
                    const checked = newInstructor.subjects.includes(prog);
                    return (
                      <label
                        key={prog}
                        className={`flex items-center gap-2 p-2 rounded-md border cursor-pointer transition-all select-none ${
                          checked
                            ? 'border-gold bg-gold/10 text-gold-ink font-bold'
                            : 'border-[var(--border-default)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-gold/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={checked}
                          onChange={() => {
                            setNewInstructor(prev => ({
                              ...prev,
                              subjects: checked
                                ? prev.subjects.filter(s => s !== prog)
                                : [...prev.subjects, prog],
                            }));
                          }}
                        />
                        <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                          checked ? 'bg-gold border-gold' : 'border-[var(--border-default)]'
                        }`}>
                          {checked && <Check className="w-2.5 h-2.5 text-black" />}
                        </span>
                        <span className="text-[11px] leading-tight">{prog}{hiddenNames.has(prog) ? ' (hidden)' : ''}</span>
                      </label>
                    );
                  })}
                </div>
                {newInstructor.subjects.length === 0 && (
                  <p className="text-[10px] text-warning mt-1.5">Select at least one program.</p>
                )}
              </div>

              {/* Status */}
              <div>
                <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                  Status
                </label>
                <select
                  value={newInstructor.status}
                  onChange={e => setNewInstructor({ ...newInstructor, status: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              {/* ── Payment Arrangement ── */}
              <div className="pt-2 border-t border-[var(--border-default)] space-y-3">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-gold-ink">
                  Payment Arrangement
                </div>

                {/* Payment Amount */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                    Payment Amount (ETB) <span className="text-danger">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newInstructor.paymentAmount}
                    onChange={e => setNewInstructor({ ...newInstructor, paymentAmount: e.target.value })}
                    placeholder="e.g. 8000"
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  />
                </div>

                {/* Payment Frequency */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                    Payment Frequency
                  </label>
                  <select
                    value={newInstructor.paymentFrequency}
                    disabled
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none opacity-70 cursor-not-allowed"
                  >
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>

                {/* Payment Start Date */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                    Payment Start Date <span className="text-danger">*</span>
                  </label>
                  <input
                    type="date"
                    value={newInstructor.paymentStartDate}
                    onChange={e => {
                      const start = e.target.value;
                      setNewInstructor({
                        ...newInstructor,
                        paymentStartDate: start,
                        firstPaymentDueDate: addMonths(start, 1),
                      });
                    }}
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  />
                </div>

                {/* First Payment Due Date (auto-calculated, editable) */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">
                    First Payment Due Date
                    <span className="ml-1 text-[var(--text-muted)] normal-case">(auto-calculated)</span>
                  </label>
                  <input
                    type="date"
                    value={newInstructor.firstPaymentDueDate}
                    onChange={e => setNewInstructor({ ...newInstructor, firstPaymentDueDate: e.target.value })}
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  />
                  <p className="text-[10px] text-[var(--text-muted)] mt-1">
                    Start date + 1 month. Each instructor gets their own independent cycle.
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={addInstructorSaving}
                  className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {addInstructorSaving && <LoaderIcon className="w-4 h-4 animate-spin" />}
                  {liveMode ? 'Add and get sign-in link' : 'Add to Roster'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddInstructorModalOpen(false);
                    setNewInstructor({ name: '', phone: '', experience: '', subjects: [], status: 'Active', paymentAmount: '', paymentFrequency: 'Monthly', paymentStartDate: new Date().toISOString().slice(0, 10), firstPaymentDueDate: addMonths(new Date().toISOString().slice(0, 10), 1) });
                  }}
                  className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all"
                >
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </div>
        )}
      </AnimatePresence>

      {shareInvite && (
        <InviteLinkDialog
          name={shareInvite.name}
          phone={shareInvite.phone}
          invite={shareInvite.invite}
          isNew={shareInvite.isNew}
          onClose={() => setShareInvite(null)}
        />
      )}

      {/* MODAL: Edit Instructor */}
      <AnimatePresence>
        {editInstructor && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-overlay backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 16, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-[var(--bg-panel)] border border-gold/40 rounded-lg p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-md bg-gold/20 border border-gold/30 text-gold-ink flex items-center justify-center">
                    <Edit className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold font-serif text-[var(--text-primary)]">Edit Instructor</h3>
                    <p className="text-[10px] text-[var(--text-muted)] font-mono">{editInstructor.id}</p>
                  </div>
                </div>
                <button
                  onClick={() => setEditInstructor(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleEditInstructorSave} className="space-y-4 text-xs">
                {/* Name */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">Full Name <span className="text-danger">*</span></label>
                  <input
                    type="text" required
                    value={editForm.name}
                    onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">Phone <span className="text-danger">*</span></label>
                  <PhoneInput
                    required
                    value={editForm.phone}
                    onChange={phone => setEditForm({ ...editForm, phone })}
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  />
                </div>

                {/* Experience */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">Years of Experience</label>
                  <input
                    type="text"
                    value={editForm.experience}
                    onChange={e => setEditForm({ ...editForm, experience: e.target.value })}
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  />
                </div>

                {/* Subjects */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-2 uppercase tracking-wide text-[10px]">
                    Subjects / Programs <span className="text-danger">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {PROGRAM_OPTIONS.map(prog => {
                      const checked = editForm.subjects.includes(prog);
                      return (
                        <label
                          key={prog}
                          className={`flex items-center gap-2 p-2 rounded-md border cursor-pointer transition-all select-none ${
                            checked
                              ? 'border-gold bg-gold/10 text-gold-ink font-bold'
                              : 'border-[var(--border-default)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-gold/40'
                          }`}
                        >
                          <input type="checkbox" className="hidden" checked={checked}
                            onChange={() => setEditForm(prev => ({
                              ...prev,
                              subjects: checked
                                ? prev.subjects.filter(s => s !== prog)
                                : [...prev.subjects, prog],
                            }))}
                          />
                          <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${checked ? 'bg-gold border-gold' : 'border-[var(--border-default)]'}`}>
                            {checked && <Check className="w-2.5 h-2.5 text-black" />}
                          </span>
                          <span className="text-[11px] leading-tight">{prog}{hiddenNames.has(prog) ? ' (hidden)' : ''}</span>
                        </label>
                      );
                    })}
                  </div>
                  {editForm.subjects.length === 0 && (
                    <p className="text-[10px] text-warning mt-1.5">Select at least one program.</p>
                  )}
                </div>

                {/* Status */}
                <div>
                  <label className="block text-[var(--text-secondary)] font-bold mb-1 uppercase tracking-wide text-[10px]">Status</label>
                  <select
                    value={editForm.status}
                    onChange={e => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full p-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-1">
                  <button type="submit"
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all"
                  >
                    Save Changes
                  </button>
                  <button type="button" onClick={() => setEditInstructor(null)}
                    className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: Transcript Viewer */}
      {selectedTranscriptStudent && (
        <div className="fixed inset-0 z-50 bg-overlay backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#FAF8F5] surface-light text-black border-4 border-gold rounded-lg p-8 max-w-2xl w-full shadow-2xl relative font-serif overflow-y-auto max-h-[90vh]">

            {/* Close */}
            <button
              onClick={() => setSelectedTranscriptStudent(null)}
              className="absolute top-4 right-4 p-1 text-gray-500 hover:text-black transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="text-center border-b-2 border-gold pb-5 mb-6">
              <div className="text-xs font-sans font-bold text-gold-ink tracking-widest uppercase mb-1">
                Official Document
              </div>
              <h2 className="text-2xl font-bold text-black">
                DARE WOMEN'S & MEN'S BEAUTY INSTITUTE
              </h2>
              <p className="text-xs text-gray-500 font-sans mt-1">
                Tsara Tsion, Burayu, Sheger City, Oromia, Ethiopia
              </p>
              <p className="text-sm font-bold text-[#7A5F00] tracking-widest uppercase mt-2">
                Academic Transcript & Practical Assessment Report
              </p>
            </div>

            {/* Student Meta */}
            <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm font-sans mb-6 bg-[#FFF8EE] border border-gold/30 rounded-md p-4">
              <div><span className="text-gray-500 text-xs uppercase font-bold">Student ID:</span><br /><span className="font-mono font-bold text-black">{selectedTranscriptStudent.id}</span></div>
              <div><span className="text-gray-500 text-xs uppercase font-bold">Full Name:</span><br /><span className="font-bold text-black">{selectedTranscriptStudent.name}</span></div>
              <div><span className="text-gray-500 text-xs uppercase font-bold">Program:</span><br /><span className="font-bold text-black">{selectedTranscriptStudent.course}</span></div>
              <div><span className="text-gray-500 text-xs uppercase font-bold">Duration:</span><br /><span className="font-bold text-black">{selectedTranscriptStudent.duration}</span></div>
              <div>
                <span className="text-gray-500 text-xs uppercase font-bold">Overall Attendance:</span><br />
                <span className={`font-bold ${selectedTranscriptStudent.attendance >= 75 ? 'text-emerald-700' : 'text-red-600'}`}>
                  {selectedTranscriptStudent.attendance}%
                </span>
              </div>
              <div>
                <span className="text-gray-500 text-xs uppercase font-bold">Competency Status:</span><br />
                <span className="font-bold text-[#7A5F00]">{selectedTranscriptStudent.competency}</span>
              </div>
            </div>

            {/* Modules Table */}
            <table className="w-full border-collapse font-sans text-sm mb-6">
              <thead>
                <tr className="bg-[#111] surface-dark">
                  <th className="p-2.5 text-left text-gold-ink text-xs uppercase font-bold">Training Unit Module</th>
                  <th className="p-2.5 text-left text-gold-ink text-xs uppercase font-bold">Hours</th>
                  <th className="p-2.5 text-left text-gold-ink text-xs uppercase font-bold">Practical Score</th>
                  <th className="p-2.5 text-left text-gold-ink text-xs uppercase font-bold">Grade</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { module: 'Safety, Sanitation & Hygiene Protocols',           hours: '40 Hours', score: '98%', grade: 'Highly Competent' },
                  { module: 'Professional Hair Cutting & Blowdry Techniques',   hours: '80 Hours', score: '92%', grade: 'Competent' },
                  { module: 'Chemical Processing, Dyeing & Weaving',            hours: '70 Hours', score: '95%', grade: 'Highly Competent' },
                  { module: 'Client Care & Beauty Salon Ethics',                hours: '30 Hours', score: '96%', grade: 'Highly Competent' },
                ].map((row, i) => (
                  <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-[#FDF8F0]'}>
                    <td className="p-2.5 border-b border-gray-100 text-xs">{row.module}</td>
                    <td className="p-2.5 border-b border-gray-100 text-xs font-mono">{row.hours}</td>
                    <td className="p-2.5 border-b border-gray-100 text-xs font-mono font-bold text-emerald-700">{row.score}</td>
                    <td className="p-2.5 border-b border-gray-100 text-xs font-bold text-[#7A5F00]">{row.grade}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Signature stamp */}
            <div className="text-right text-xs font-sans text-gray-500 border-t border-gold/30 pt-4 mb-6">
              <p className="font-bold text-gold-ink">Authorized Registrar Signature & Seal</p>
              <p>Dare Beauty Institute • Tsara Tsion, Burayu, Sheger City</p>
              <p className="font-mono text-gray-500 mt-1">Generated: {new Date().toLocaleDateString()}</p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-center gap-3 font-sans">
              <button
                onClick={() => printTranscriptModal(selectedTranscriptStudent)}
                className="px-6 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold flex items-center gap-2 transition-colors shadow"
              >
                <Printer className="w-4 h-4" />
                Print Transcript
              </button>
              <button
                onClick={() => setSelectedTranscriptStudent(null)}
                className="px-6 py-2.5 rounded-md bg-gray-200 hover:bg-gray-300 text-black font-bold text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Print Certificate Modal */}
      {selectedCertPrint && (
        <div className="fixed inset-0 z-50 bg-overlay backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white surface-light text-black border-8 border-double border-gold rounded-lg p-10 max-w-3xl w-full text-center space-y-6 shadow-2xl relative">
            <button
              onClick={() => setSelectedCertPrint(null)}
              className="absolute top-4 right-4 p-2 text-gray-500 hover:text-black bg-white rounded-full hover:bg-gray-100 transition-all"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Certificate Preview (matching Student Dashboard style) */}
            <div className="text-gold-ink font-mono text-xs uppercase tracking-widest font-bold">
              Vocational Diploma Certification
            </div>

            <h3 className="text-3xl font-serif font-bold text-black tracking-wide">
              Dare Women's & Men's Beauty Institute
            </h3>

            <p className="text-sm text-gray-600 font-serif italic">
              ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም
            </p>

            <p className="text-xs text-gray-600 uppercase tracking-widest mt-6">This is to certify that</p>

            <div className="text-4xl font-serif font-bold text-gold-ink border-b-2 border-gold inline-block px-8 py-2">
              {selectedCertPrint.studentName}
            </div>

            <p className="text-sm text-gray-700 max-w-xl mx-auto leading-relaxed">
              has successfully fulfilled all academic and practical lab requirements in
              <br/><strong className="text-black text-base">{selectedCertPrint.program}</strong>
              <br/>with a final grade evaluation of <strong className="text-emerald-700">{selectedCertPrint.grade}</strong>.
            </p>

            {/* Verification Section */}
            <div className="pt-6 border-t border-gray-300 flex items-center justify-between text-xs text-gray-600">
              <div className="text-left">
                <div className="font-bold text-gold-ink text-xs mb-1">VERIFICATION CODE</div>
                <div className="font-mono text-black font-bold">{selectedCertPrint.certNo}</div>
              </div>
              <div className="font-serif text-gold-ink font-bold italic text-sm">
                Verified & Accredited
              </div>
              <div className="text-right">
                <div className="font-bold text-gray-500 text-xs mb-1">ISSUE DATE</div>
                <div className="font-mono text-black">{selectedCertPrint.issueDate}</div>
              </div>
            </div>

            {/* Print Button */}
            <div className="pt-4 flex items-center justify-center gap-3">
              <button
                onClick={() => handlePrintCertificate(selectedCertPrint)}
                className="px-6 py-3 rounded-md bg-gradient-to-r from-gold to-gold text-black font-bold text-sm hover:brightness-110 flex items-center gap-2 transition-all shadow-lg"
              >
                <Printer className="w-5 h-5" />
                Print Certificate
              </button>
              <button
                onClick={() => setSelectedCertPrint(null)}
                className="px-6 py-3 rounded-md bg-gray-200 text-gray-700 font-bold text-sm hover:bg-gray-300 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
