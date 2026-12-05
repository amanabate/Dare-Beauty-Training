import React, { useState } from 'react';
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
import { DetailBody, DetailHeader, DetailImage, DetailPanel, DetailSection, DetailText, rowProps, rowTitleClass } from './DetailPanel';
import { DashboardLangDropdown } from './DashboardLangDropdown';
import { SidebarBackdrop, SidebarToggle, sidebarClasses, useMobileSidebar } from './MobileSidebar';
import { INITIAL_ASSESSMENTS, PracticalAssessment, scoreToCompetency, avgScore } from './InstructorDashboard';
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

// Mock Student Profile
const STUDENT_DATA = {
  id: 'REG-2026-005',
  fullName: 'Bethlehem Worku',
  amharicName: 'ቤተልሔም ወርቁ',
  photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
  program: 'Professional Hair Dressing & Advanced Styling',
  amharicProgram: 'ሙያዊ የፀጉር አሰራር እና ዘመናዊ ስታይሊንግ',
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

const PAYMENT_HISTORY = [
  { id: 'REC-901', date: '2026-01-08', amount: '6,000 ETB', method: 'Telebirr', status: 'Verified & Paid', receiptUrl: '#' },
  { id: 'REC-902', date: '2026-04-05', amount: '6,000 ETB', method: 'CBO Mobile Banking', status: 'Verified & Paid', receiptUrl: '#' }
];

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
  const [profilePhoto, setProfilePhoto] = useState<string>(STUDENT_DATA.photo);
  const [editPhone, setEditPhone] = useState(STUDENT_DATA.phone);
  const [editEmail, setEditEmail] = useState(STUDENT_DATA.email);
  const [uploadedReceipt, setUploadedReceipt] = useState<File | null>(null);
  // Row whose details are open in the right-side panel.
  const [detail, setDetail] = useState<{ kind: 'assessment' | 'payment'; id: string } | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [receiptUploadSuccess, setReceiptUploadSuccess] = useState(false);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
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
          <SidebarToggle open={sidebar.open} onToggle={sidebar.toggle} />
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
            className="p-1.5 rounded-xl bg-[var(--bg-glass)] hover:bg-hover text-[var(--text-secondary)] transition-all border border-[var(--border-default)]"
            title="Toggle Light/Dark Theme"
          >
            {themeMode === 'light' ? <Sun className="w-4 h-4 text-warning" /> : <Moon className="w-4 h-4 text-gold-ink" />}
          </button>

          <button
            onClick={onLogout}
            title="Sign Out"
            className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-danger hover:text-danger transition-all border border-red-500/20"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Layout Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Navigation Sidebar */}
        <SidebarBackdrop open={sidebar.open} onClose={sidebar.close} />
        <aside className={sidebarClasses(sidebar.open)} onClick={sidebar.closeOnNavigate}>
          <div className="space-y-1">
            {/* Student Mini Avatar Card */}
            <div className="p-3 mb-3 rounded-2xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-gold/30 flex items-center space-x-3">
              <img
                src={profilePhoto}
                alt={STUDENT_DATA.fullName}
                className="w-10 h-10 rounded-full object-cover border-2 border-gold"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">{STUDENT_DATA.fullName}</div>
                <div className="text-[10px] text-gold-ink font-mono font-bold truncate">{STUDENT_DATA.id}</div>
              </div>
            </div>

            <div className="px-3 py-1 text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest font-bold">
              Main
            </div>

            <button
              onClick={() => setActiveTab('overview')}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-3 transition-all ${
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
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-3 transition-all ${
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
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-3 transition-all ${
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
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-3 transition-all ${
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
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'payments'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Fees</span>
            </button>
          </div>

          <div className="pt-3 border-t border-[var(--border-default)] mt-4 space-y-2">
            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'settings'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
            
            <div className="p-3 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border-default)] flex items-center space-x-3">
              <img
                src={profilePhoto}
                alt={STUDENT_DATA.fullName}
                className="w-8 h-8 rounded-full object-cover border-2 border-gold shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">{STUDENT_DATA.fullName}</div>
                <div className="text-[10px] text-[var(--text-secondary)] font-mono">Student</div>
              </div>
            </div>
            
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-danger hover:text-danger hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Right Main Content Pane */}
        <main className="flex-1 min-w-0 bg-[var(--bg-sidebar)] text-[var(--text-primary)] overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Welcome Card */}
              <div className="p-4 sm:p-6 rounded-3xl bg-gradient-to-r from-[var(--bg-base)] via-[var(--bg-panel)] to-[var(--bg-base)] border border-gold/40 relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 sm:gap-5 text-center sm:text-left w-full md:w-auto">
                  <img
                    src={profilePhoto}
                    alt={STUDENT_DATA.fullName}
                    className="w-20 h-20 rounded-2xl object-cover border-2 border-gold shadow-xl shrink-0"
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
                <div className="w-full md:w-64 bg-inset p-4 rounded-2xl border border-[var(--border-default)] shrink-0">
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
                <StatCard label="Attendance" value={`${STUDENT_DATA.overallAttendance}%`} icon={<CalendarCheck />} tone="success" hint="Excellent record" />
                <StatCard label="Average Grade" value="96%" icon={<Award />} tone="gold" hint="Highly competent" />
                <StatCard label="Fees" value="Paid" textValue icon={<CreditCard />} tone="success" hint="12,000 ETB settled" hintTone="neutral" />
                <StatCard label="Instructor" value={STUDENT_DATA.instructor} textValue icon={<User />} tone="info" hint={STUDENT_DATA.instructorPhone} hintTone="gold" />
              </div>

              {/* Weekly Schedule */}
              <div className="grid grid-cols-1 gap-6">
                {/* Upcoming Weekly Schedule */}
                <div className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center justify-between">
                    <span>Weekly Class & Lab Schedule</span>
                    <button onClick={() => setActiveTab('program')} className="text-xs text-gold-ink hover:underline">View Full Details</button>
                  </h3>

                  <div className="space-y-2.5">
                    {WEEKLY_SCHEDULE.map((item, i) => (
                      <div key={i} className="p-3.5 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-gold-ink">{item.day} • {item.time}</div>
                          <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">{item.module}</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-[var(--bg-glass)] text-[var(--text-secondary)] font-mono text-[10px] shrink-0">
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
              {/* Profile Settings Card */}
              <div className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-6">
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
                  <img src={profilePhoto} alt="Student Avatar" className="w-20 h-20 rounded-2xl object-cover border-2 border-gold" />
                  <div className="space-y-2">
                    <label className="cursor-pointer inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-gold text-black font-bold text-xs hover:brightness-110 transition-all">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload New Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setProfilePhoto(URL.createObjectURL(e.target.files[0]));
                          }
                        }}
                      />
                    </label>
                    <p className="text-[10px] text-[var(--text-secondary)]">Allowed formats: JPG, PNG. Max 2MB.</p>
                  </div>
                </div>

                {/* Form fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Full Name (English)</label>
                    <input type="text" readOnly value={STUDENT_DATA.fullName} className="w-full mt-1 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Full Name (Amharic)</label>
                    <input type="text" readOnly value={STUDENT_DATA.amharicName} className="w-full mt-1 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] font-serif cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Phone Number</label>
                    <input type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="w-full mt-1 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Email Address</label>
                    <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="w-full mt-1 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] outline-none focus:border-gold transition-all" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Residential Address</label>
                    <input type="text" readOnly value={STUDENT_DATA.address} className="w-full mt-1 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Emergency Contact Person</label>
                    <input type="text" readOnly value={STUDENT_DATA.emergencyContact} className="w-full mt-1 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--border-default)] flex justify-end">
                  <button 
                    onClick={() => {
                      alert('Profile contact info saved successfully!');
                    }} 
                    className="px-5 py-2.5 rounded-xl bg-gold text-black font-bold text-xs hover:brightness-110 transition-all flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Save Profile Updates
                  </button>
                </div>
              </div>

              {/* Change Password Card */}
              <div className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-6">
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
                      className="w-full p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all" 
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
                        className="w-full p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all" 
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
                        className="w-full p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all" 
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30">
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
                      className="px-5 py-2.5 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-default)] text-[var(--text-secondary)] font-bold text-xs hover:bg-hover transition-all"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      disabled={passwordChangeSuccess}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
              <div className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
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
            // Find this student's assessments from the instructor's records
            const myAssessments = INITIAL_ASSESSMENTS
              .filter(a => a.studentId === STUDENT_DATA.id)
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
                    <div key={c.label} className={`p-4 rounded-2xl border text-center transition-all ${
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
                <div className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-5">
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
                      <p className="text-sm text-[var(--text-muted)]">No assessments recorded yet.</p>
                      <p className="text-xs text-[var(--text-muted)] mt-1">Your instructor will add scores after each practical session.</p>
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

          {/* TAB 8: PAYMENTS */}
          {activeTab === 'payments' && (
            <div className="space-y-6">
              <div className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Tuition & Payment Receipts</h2>
                    <p className="text-xs text-[var(--text-secondary)]">Track tuition installments and upload transfer payment receipts.</p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-mono text-[var(--text-secondary)] uppercase">Outstanding Balance:</span>
                    <div className="text-xl font-mono font-bold text-success">{STUDENT_DATA.balance}</div>
                  </div>
                </div>

                {/* Upload Receipt Modal Box */}
                <div className="p-5 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border-subtle)] space-y-3">
                  <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center space-x-2">
                    <CreditCard className="w-4 h-4 text-gold-ink" />
                    <span>Submit Payment Receipt Screenshot</span>
                  </h3>

                  {!uploadedReceipt && !isUploadingReceipt ? (
                    // Empty State - Upload Zone
                    <label className="cursor-pointer block p-8 rounded-xl bg-[var(--bg-glass)] border-2 border-dashed border-gold/50 text-center hover:bg-hover transition-all">
                      <Upload className="w-8 h-8 mx-auto mb-2 text-gold-ink" />
                      <p className="text-sm font-semibold text-[var(--text-primary)] mb-1">Click to upload screenshot</p>
                      <p className="text-xs text-[var(--text-secondary)]">Telebirr, CBE Birr, or Bank Transfer receipt</p>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            const file = e.target.files[0];
                            setIsUploadingReceipt(true);
                            
                            // Create preview URL
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              // Simulate upload delay for better UX
                              setTimeout(() => {
                                setReceiptPreview(reader.result as string);
                                setUploadedReceipt(file);
                                setIsUploadingReceipt(false);
                              }, 1500);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  ) : isUploadingReceipt ? (
                    // Uploading State - Loading Animation
                    <div className="p-8 rounded-xl bg-[var(--bg-panel)] border-2 border-gold/50 text-center space-y-4">
                      <div className="relative w-16 h-16 mx-auto">
                        <div className="absolute inset-0 border-4 border-gold/20 rounded-full"></div>
                        <div className="absolute inset-0 border-4 border-transparent border-t-gold rounded-full animate-spin"></div>
                        <Upload className="absolute inset-0 m-auto w-6 h-6 text-gold-ink" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)] mb-1">Uploading receipt...</p>
                        <p className="text-xs text-[var(--text-secondary)]">Processing your payment screenshot</p>
                      </div>
                      {/* Progress bar */}
                      <div className="w-full bg-hover rounded-full h-2 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-gold to-amber-300 rounded-full animate-pulse" style={{ width: '75%' }}></div>
                      </div>
                    </div>
                  ) : uploadedReceipt ? (
                    // Uploaded State - Preview & Actions
                    <div className="space-y-3">
                      {/* Success Badge */}
                      <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                        <CheckCircle2 className="w-5 h-5 text-success animate-pulse" />
                        <span className="text-sm font-bold text-success">Receipt Uploaded Successfully</span>
                      </div>

                      {/* Image Preview */}
                      <div className="relative rounded-xl overflow-hidden border-2 border-emerald-500/50 bg-black/40 shadow-lg">
                        <img 
                          src={receiptPreview || ''} 
                          alt="Receipt preview" 
                          className="w-full h-64 object-contain"
                        />
                        {/* Remove button overlay */}
                        <button
                          onClick={() => {
                            setUploadedReceipt(null);
                            setReceiptPreview(null);
                            setReceiptUploadSuccess(false);
                          }}
                          className="absolute top-3 right-3 p-2 rounded-lg bg-red-500 hover:bg-red-600 text-white transition-all shadow-lg flex items-center gap-1.5 text-xs font-bold"
                          title="Remove receipt"
                        >
                          <X className="w-4 h-4" />
                          Remove
                        </button>
                      </div>

                      {/* File Info Card */}
                      <div className="p-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-default)]">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-5 h-5 text-success" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-[var(--text-primary)] truncate">{uploadedReceipt.name}</p>
                              <p className="text-[10px] text-[var(--text-secondary)] font-mono">
                                {(uploadedReceipt.size / 1024).toFixed(1)} KB • Ready to submit
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Submit Button */}
                      <button
                        onClick={() => {
                          if (uploadedReceipt) {
                            setReceiptUploadSuccess(true);
                            setTimeout(() => {
                              setReceiptUploadSuccess(false);
                              setUploadedReceipt(null);
                              setReceiptPreview(null);
                            }, 3000);
                          }
                        }}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-gold to-amber-400 text-black font-bold text-sm hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-lg"
                      >
                        <Upload className="w-5 h-5" />
                        Submit Receipt to Finance Department
                      </button>
                    </div>
                  ) : null}

                  {receiptUploadSuccess && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-success text-sm font-bold flex items-start gap-3"
                    >
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold mb-1">Receipt Submitted!</p>
                        <p className="text-xs font-normal">Finance department will review your payment within 24 hours.</p>
                      </div>
                    </motion.div>
                  )}
                </div>

                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-default)] text-gold-ink font-mono text-[10px] uppercase">
                      <th className="py-2">Receipt No</th>
                      <th className="py-2">Date</th>
                      <th className="py-2">Amount Paid</th>
                      <th className="py-2">Payment Method</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {PAYMENT_HISTORY.map(p => (
                      <tr key={p.id} {...rowProps(() => setDetail({ kind: 'payment', id: p.id }), { selected: detail?.kind === 'payment' && detail.id === p.id, label: `Receipt ${p.id}, view details` })}>
                        <td className="py-3 font-mono font-bold text-gold-ink"><span className={rowTitleClass}>{p.id}</span></td>
                        <td className="py-3 text-[var(--text-secondary)] font-mono">{p.date}</td>
                        <td className="py-3 font-mono font-bold text-[var(--text-primary)]">{p.amount}</td>
                        <td className="py-3 text-[var(--text-secondary)]">{p.method}</td>
                        <td className="py-3">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-success text-[10px] font-bold">
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* ── Row details (right side) ─────────────────────────────────────────── */}
      {(() => {
        const close = () => setDetail(null);
        const as = detail?.kind === 'assessment' ? INITIAL_ASSESSMENTS.find(x => x.id === detail.id) : undefined;
        const pay = detail?.kind === 'payment' ? PAYMENT_HISTORY.find(x => x.id === detail.id) : undefined;
        const pct = as ? Math.round((as.score / as.maxScore) * 100) : 0;
        const tone = pct >= 90 ? 'text-success' : pct >= 75 ? 'text-gold-ink' : 'text-danger';
        return (
          <>
            <DetailPanel open={!!as} onClose={close} label={as ? `${as.unit} assessment` : 'Assessment'}>
              {as && (
                <>
                  <DetailHeader icon={<Award />} eyebrow={as.date} title={as.unit} onClose={close} />
                  <DetailBody>
                    <div className="p-4 rounded-2xl bg-inset space-y-2">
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

            <DetailPanel open={!!pay} onClose={close} label={pay ? `Receipt ${pay.id}` : 'Payment'}>
              {pay && (
                <>
                  <DetailHeader
                    icon={<CreditCard />}
                    eyebrow={pay.id}
                    title="Payment receipt"
                    badge={<span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-success text-[10px] font-bold">{pay.status}</span>}
                    onClose={close}
                  />
                  <DetailBody>
                    <div className="p-4 rounded-2xl bg-inset">
                      <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Amount paid</div>
                      <div className="text-2xl font-mono font-bold text-[var(--text-primary)] mt-1">{pay.amount}</div>
                    </div>
                    <DetailSection title="Payment" rows={[
                      ['Receipt no', <span className="font-mono">{pay.id}</span>],
                      ['Date', pay.date],
                      ['Method', pay.method],
                      ['Program', STUDENT_DATA.program],
                      ['Student', `${STUDENT_DATA.fullName} · ${STUDENT_DATA.id}`],
                    ]} />
                    {pay.receiptUrl && pay.receiptUrl !== '#' && (
                      <DetailSection title="Receipt"><DetailImage src={pay.receiptUrl} alt={`Receipt ${pay.id}`} /></DetailSection>
                    )}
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
