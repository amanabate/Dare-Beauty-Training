import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UserCheck,
  User,
  BookOpen,
  CalendarCheck,
  Award,
  X,
  Plus,
  CheckCircle2,
  Clock,
  Download,
  Printer,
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
  Search,
  CheckSquare,
  XSquare,
  BarChart3,
  Calendar,
  Users,
  LogOut,
  Settings,
} from 'lucide-react';
import { Language, ThemeMode, UserAccount } from '../../types';
import { exportToCSV } from '../../utils/exportUtils';
import SavePdfButton from '../shared/SavePdfButton';
import { AttendanceHeatmap } from './AttendanceHeatmap';
import { StatCard } from './StatCard';
import { SidebarProfile } from './SidebarProfile';
import { AccountSettingsCard } from './AccountSettingsCard';
import { LayoutToggle, usePersistedLayout } from './LayoutToggle';
import { DetailBody, DetailHeader, DetailPanel, DetailSection, DetailText, rowProps, rowTitleClass, stopRowClick } from './DetailPanel';
import { AttendanceSuccessModal } from '../modals/AttendanceSuccessModal';
import { usePublicPrograms } from '../../data/programsStore';
import { hasServerSession } from '../../data/admissionsApi';
import {
  apiErrorText, createAssessments, deleteAssessment, listAssessments, listRoster, updateAssessment,
  type ApiAssessment, type RosterStudent,
} from '../../data/assessmentsApi';
import { DashboardLangDropdown } from './DashboardLangDropdown';
import { MobileTabBar, SidebarBackdrop, sidebarClasses, useMobileSidebar } from './MobileSidebar';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';

interface InstructorDashboardProps {
  currentLang: Language;
  onChangeLang: (lang: Language) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  currentUser?: UserAccount | null;
  onLogout?: () => void;
}

type InstructorTab =
  | 'overview'
  | 'schedule'
  | 'students'
  | 'attendance'
  | 'grades'
  | 'addassessment'
  | 'programs'
  | 'certification'
  | 'reports'
  | 'settings';

// Initial Mock Datasets for Instructor
const INSTRUCTOR_DATA = {
  id: 'INS-101',
  name: 'Selamawit Abera',
  amharicName: 'ሰላማዊት አበራ',
  title: 'Senior Hair Artistry Master Trainer & TVET Assessor',
  photo: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=500&auto=format&fit=crop&q=80',
  totalStudents: 120,
  pendingAttendance: 1, // Today morning session
  pendingGrades: 4, // Modules waiting for practical score
  experience: '8 Years Practical Salon & Training Experience',
  phone: '+251 91 777 8899',
  email: 'selamawit.abera@darebeauty.edu.et',
  officeRoom: 'Faculty Hub A - Studio 3'
};

// ─── Practical Assessment Types ───────────────────────────────────────────────

export interface PracticalAssessment {
  id: string;
  studentId: string;
  unit: string;          // e.g. "Hair Cutting & Blowdry"
  date: string;          // YYYY-MM-DD
  score: number;         // 0–100
  maxScore: number;      // default 100
  notes: string;
  gradedBy: string;      // instructor name
}

type CompetencyLevel = 'Highly Competent' | 'Competent' | 'Developing Competence';

export function scoreToCompetency(score: number): CompetencyLevel {
  if (score >= 90) return 'Highly Competent';
  if (score >= 75) return 'Competent';
  return 'Developing Competence';
}

/** Average result in percent (each assessment counted against its own max score). */
export function avgScore(assessments: PracticalAssessment[]): number {
  if (!assessments.length) return 0;
  return Math.round(assessments.reduce((s, a) => s + (a.score / (a.maxScore || 100)) * 100, 0) / assessments.length);
}

/** Today's date (YYYY-MM-DD) on this device's own calendar, not UTC. */
function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Highest max score an assessment can have. */
const MAX_SCORE_LIMIT = 200;

/** The max score as typed: whole number 1–200, or '' while the field is being cleared. */
function cleanMaxScore(value: string): string {
  if (value.trim() === '') return '';
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return '';
  return String(Math.min(MAX_SCORE_LIMIT, Math.max(1, n)));
}

/**
 * A score as typed, kept between 0 and the max score (a score above the max becomes the max).
 * Up to one decimal place; '' stays empty (= no score).
 */
function cleanScore(value: string, maxScore: string): string {
  if (value.trim() === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  const max = Number(maxScore) > 0 ? Number(maxScore) : 100;
  const kept = Math.min(max, Math.max(0, n));
  return kept === n ? value.replace(/(\.\d)\d+$/, '$1') : String(kept);
}

/** Percent of the max score (0–100). */
const percentOf = (score: number, maxScore: string | number) => {
  const max = Number(maxScore) > 0 ? Number(maxScore) : 100;
  return Math.round((score / max) * 100);
};

// Seed: 2–3 pre-existing assessments per student
export const INITIAL_ASSESSMENTS: PracticalAssessment[] = [
  // REG-2026-001 Abebe
  { id: 'asmnt-001-1', studentId: 'REG-2026-001', unit: 'Safety, Sanitation & Hygiene Protocols',           date: '2026-07-10', score: 88, maxScore: 100, notes: 'Good hygiene awareness, minor lapses on autoclave protocol.', gradedBy: 'Selamawit Abera' },
  { id: 'asmnt-001-2', studentId: 'REG-2026-001', unit: 'Professional Hair Cutting & Blowdry Techniques',   date: '2026-07-24', score: 92, maxScore: 100, notes: 'Excellent blowdry finish. Scissor angle needs consistency.', gradedBy: 'Selamawit Abera' },
  // REG-2026-002 Tigist
  { id: 'asmnt-002-1', studentId: 'REG-2026-002', unit: 'Client Care & Beauty Salon Ethics',                date: '2026-07-12', score: 96, maxScore: 100, notes: 'Outstanding client consultation and professional manner.', gradedBy: 'Selamawit Abera' },
  { id: 'asmnt-002-2', studentId: 'REG-2026-002', unit: 'Advanced Braid Artistry & Extensions',            date: '2026-07-28', score: 97, maxScore: 100, notes: 'Exceptional extension work. Highly competent student.', gradedBy: 'Selamawit Abera' },
  // REG-2026-003 Chala
  { id: 'asmnt-003-1', studentId: 'REG-2026-003', unit: 'Safety, Sanitation & Hygiene Protocols',           date: '2026-07-11', score: 68, maxScore: 100, notes: 'Needs improvement in tool sterilisation procedures.', gradedBy: 'Selamawit Abera' },
  { id: 'asmnt-003-2', studentId: 'REG-2026-003', unit: 'Chemical Processing, Dyeing & Weaving',           date: '2026-07-25', score: 72, maxScore: 100, notes: 'Timing errors in relaxer neutralisation. Retake recommended.', gradedBy: 'Selamawit Abera' },
  // REG-2026-004 Selam
  { id: 'asmnt-004-1', studentId: 'REG-2026-004', unit: 'Professional Hair Cutting & Blowdry Techniques',   date: '2026-07-15', score: 89, maxScore: 100, notes: 'Clean layered cut. Blowdry tension slightly uneven.', gradedBy: 'Selamawit Abera' },
  { id: 'asmnt-004-2', studentId: 'REG-2026-004', unit: 'Scalp Treatment & Keratin Infusion',              date: '2026-07-30', score: 91, maxScore: 100, notes: 'Very thorough scalp analysis. Product application well-timed.', gradedBy: 'Selamawit Abera' },
  // REG-2026-005 Bethlehem
  { id: 'asmnt-005-1', studentId: 'REG-2026-005', unit: 'Bridal & Special Occasion Styling',               date: '2026-07-18', score: 99, maxScore: 100, notes: 'Near-perfect bridal updo. Model feedback was outstanding.', gradedBy: 'Selamawit Abera' },
  { id: 'asmnt-005-2', studentId: 'REG-2026-005', unit: 'Practical Skills Final Assessment',               date: '2026-08-01', score: 97, maxScore: 100, notes: 'Excellent overall practical performance. Highest in cohort.', gradedBy: 'Selamawit Abera' },
  // REG-2026-008 Dawit
  { id: 'asmnt-008-1', studentId: 'REG-2026-008', unit: 'Safety, Sanitation & Hygiene Protocols',           date: '2026-07-10', score: 65, maxScore: 100, notes: 'Missed disinfection steps. Needs supervised repeat.', gradedBy: 'Selamawit Abera' },
  { id: 'asmnt-008-2', studentId: 'REG-2026-008', unit: 'Chemical Processing, Dyeing & Weaving',           date: '2026-07-26', score: 70, maxScore: 100, notes: 'Product mixing ratio off. Additional lab session assigned.', gradedBy: 'Selamawit Abera' },
];

const INITIAL_ASSIGNED_STUDENTS = [
  { id: 'REG-2026-001', name: 'Abebe Kebede', course: 'Hair Dressing & Styling', shift: 'Morning', attendanceRate: 88, competency: 'Competent', todayAttendance: 'Present', lastGrade: 92 },
  { id: 'REG-2026-002', name: 'Tigist Haile', course: 'Professional Makeup Artistry', shift: 'Morning', attendanceRate: 94, competency: 'Highly Competent', todayAttendance: 'Present', lastGrade: 96 },
  { id: 'REG-2026-003', name: 'Chala Bekele', course: 'Barbering & Men\'s Grooming', shift: 'Afternoon', attendanceRate: 68, competency: 'Developing Competence', todayAttendance: 'Absent', lastGrade: 70 },
  { id: 'REG-2026-004', name: 'Selam Alemu', course: 'Nail Technology & Nail Art', shift: 'Morning', attendanceRate: 91, competency: 'Competent', todayAttendance: 'Present', lastGrade: 89 },
  { id: 'REG-2026-005', name: 'Bethlehem Worku', course: 'Hair Dressing & Styling', shift: 'Morning', attendanceRate: 98, competency: 'Highly Competent', todayAttendance: 'Present', lastGrade: 98 },
  { id: 'REG-2026-008', name: 'Dawit Tadesse', course: 'Barbering & Men\'s Grooming', shift: 'Weekend', attendanceRate: 64, competency: 'Developing Competence', todayAttendance: 'Late', lastGrade: 68 }
];

const TODAY_CLASSES = [
  { time: '08:30 AM - 10:30 AM', program: 'Hair Chemical Processing & Color Theory', room: 'Lab Studio A', shift: 'Morning', studentCount: 28, attendanceTaken: true },
  { time: '11:00 AM - 01:00 PM', program: 'Precision Cutting & Styling Practical Lab', room: 'Practice Salon B', shift: 'Morning', studentCount: 32, attendanceTaken: false },
  { time: '02:00 PM - 04:30 PM', program: 'Advanced Weaving & Model Evaluations', room: 'Main Studio Floor', shift: 'Afternoon', studentCount: 25, attendanceTaken: false }
];

const WEEKLY_TIMETABLE = [
  { day: 'Monday', morning: 'Hair Chemical Theory (Lab A)', afternoon: 'Salon Safety & Hygiene (Hall 1)', evening: 'Free / Consultations' },
  { day: 'Tuesday', morning: 'Precision Hair Cutting Lab B', afternoon: 'Bridal Updo Styling (Studio A)', evening: 'Retake Assessments' },
  { day: 'Wednesday', morning: 'Traditional Ethiopian Braiding', afternoon: 'Client Diagnosis & Scalp Care', evening: 'Staff Academic Sync' },
  { day: 'Thursday', morning: 'Chemical Color Processing', afternoon: 'Live Model Evaluation Floor', evening: 'Lab Prep' },
  { day: 'Friday', morning: 'Practical Skills Assessment', afternoon: 'Faculty Grading Session', evening: 'Weekend Class Prep' }
];

const ANNOUNCEMENTS_LIST = [
  { id: 'ann-1', title: 'Practical Assessment Score Submission', date: 'August 04, 2026', body: 'All instructors must upload practical competency scores for diploma candidates before Friday 5:00 PM.' },
  { id: 'ann-2', title: 'Faculty Development Workshop', date: 'August 01, 2026', body: 'Quarterly training on modern organic dye formulations and salon sanitation guidelines in Conference Room B.' }
];

export const InstructorDashboard: React.FC<InstructorDashboardProps> = ({
  currentLang,
  onChangeLang,
  themeMode,
  onChangeTheme,
  currentUser,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<InstructorTab>('overview');
  const sidebar = useMobileSidebar();
  // Signed in with a real account: students and assessments come from (and are saved to) the
  // server, so students see their results. Otherwise the built-in sample data is shown.
  const [live] = useState(() => hasServerSession() && (currentUser?.role === 'Instructor' || currentUser?.role === 'Admin'));
  const [studentsList, setStudentsList] = useState<typeof INITIAL_ASSIGNED_STUDENTS>(() => (live ? [] : INITIAL_ASSIGNED_STUDENTS));
  const [serverState, setServerState] = useState<{ loading: boolean; error?: string }>({ loading: live });
  const [savingAssessment, setSavingAssessment] = useState(false);
  // Row whose details are open in the right-side panel.
  const [detail, setDetail] = useState<{ kind: 'student' | 'assessment'; id: string } | null>(null);
  /** A student's name that opens their details in the half-page panel (from any page). */
  const studentName = (id: string, name: string) => (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); setDetail({ kind: 'student', id }); }}
      title={`View ${name}'s details`}
      className="text-left hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 hover:decoration-gold transition-colors"
    >
      {name}
    </button>
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedShiftFilter, setSelectedShiftFilter] = useState('All');
  
  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState(false);
  
  // The programs this instructor leads, as set on the admin Programs page (live: a program the
  // admin adds or reassigns shows up here too).
  const programs = usePublicPrograms();
  const instructorName = (currentUser?.fullName || INSTRUCTOR_DATA.name).trim().toLowerCase();
  const assignedPrograms = programs.filter(p => !!instructorName && (p.instructor ?? '').toLowerCase().includes(instructorName));
  const assignedKey = assignedPrograms.map(p => p.name).join('|');

  // Load approved applications from localStorage
  const [approvedApplications, setApprovedApplications] = React.useState<any[]>([]);
  
  React.useEffect(() => {
    const loadApprovedApplications = () => {
      try {
        const savedApps = localStorage.getItem('dare_applications');
        if (savedApps) {
          const apps = JSON.parse(savedApps);
          // Filter only approved applications that match instructor's courses
          const approved = apps.filter((app: any) => 
            app.status === 'Approved & Registered' &&
            assignedKey.split('|').some(name => !!name && (app.program === name || app.program?.includes(name)))
          );
          setApprovedApplications(approved);
          console.log('📋 Instructor - Loaded approved applications:', approved);
        }
      } catch (error) {
        console.error('❌ Failed to load approved applications:', error);
      }
    };

    loadApprovedApplications();

    // Reload when window regains focus
    const handleFocus = () => {
      console.log('👀 Instructor window focused - checking for new approved applications');
      loadApprovedApplications();
    };
    window.addEventListener('focus', handleFocus);

    return () => window.removeEventListener('focus', handleFocus);
  }, [assignedKey]);
  
  // Attendance Success Modal State
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [attendanceStats, setAttendanceStats] = useState({
    total: 0,
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
  });

  const handleSubmitFinalRollCall = () => {
    let present = 0;
    let late = 0;
    let absent = 0;
    studentsList.forEach(s => {
      if (s.todayAttendance === 'Present') present++;
      else if (s.todayAttendance === 'Late') late++;
      else if (s.todayAttendance === 'Absent') absent++;
      else present++;
    });

    setAttendanceStats({
      total: studentsList.length,
      present,
      late,
      absent,
      excused: 0,
    });
    setIsAttendanceModalOpen(true);
  };
  
  // ── Grade management state ────────────────────────────────────────────────────
  const [assessments, setAssessments] = useState<PracticalAssessment[]>(() => (live ? [] : INITIAL_ASSESSMENTS));

  const toAssessment = (a: ApiAssessment): PracticalAssessment => ({
    id: a.id, studentId: a.studentId, unit: a.unit, date: a.date, score: a.score, maxScore: a.maxScore, notes: a.notes, gradedBy: a.gradedBy,
  });

  const loadFromServer = React.useCallback(async () => {
    const toRosterRow = (st: RosterStudent): typeof INITIAL_ASSIGNED_STUDENTS[number] => ({
      id: st.id,
      name: st.name,
      course: st.course,
      shift: st.shift ? st.shift.charAt(0).toUpperCase() + st.shift.slice(1) : '—',
      attendanceRate: st.attendance,
      competency: st.competency ?? '—',
      todayAttendance: 'Present',
      lastGrade: st.average ?? 0,
    });
    try {
      const [roster, rows] = await Promise.all([listRoster(), listAssessments()]);
      setStudentsList(roster.map(toRosterRow));
      setAssessments(rows.map(a => ({
        id: a.id, studentId: a.studentId, unit: a.unit, date: a.date, score: a.score, maxScore: a.maxScore, notes: a.notes, gradedBy: a.gradedBy,
      })));
      setServerState({ loading: false });
    } catch (e) {
      setServerState({ loading: false, error: apiErrorText(e, 'Could not load your students and assessments.') });
    }
  }, []);

  useEffect(() => {
    if (!live) return;
    void loadFromServer();
    const onFocus = () => { void loadFromServer(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [live, loadFromServer]);
  const [gradeTab, setGradeTab] = useState<'roster' | 'detail'>('roster');
  const [gradingStudentId, setGradingStudentId] = useState<string | null>(null);
  const [gradeSearchTerm, setGradeSearchTerm] = useState('');
  const [gradeViewMode, setGradeViewMode] = usePersistedLayout('instructor-grades-layout');

  // Add / Edit modal
  type AssessmentFormState = {
    id: string | null;        // null = new
    unit: string;
    date: string;
    score: string;
    maxScore: string;
    notes: string;
  };
  const EMPTY_FORM: AssessmentFormState = {
    id: null,
    unit: '',
    date: todayLocal(),
    score: '',
    maxScore: '100',
    notes: '',
  };
  const [assessmentModal, setAssessmentModal] = useState<{ open: boolean; form: AssessmentFormState }>({
    open: false,
    form: EMPTY_FORM,
  });
  
  // Quick assessment form state (for Add Assessment tab - bulk entry for all students)
  const [quickAssessmentForm, setQuickAssessmentForm] = useState({
    unit: '',
    date: todayLocal(),
    maxScore: '100',
    notes: '',
  });
  // Individual scores for each student
  const [studentScores, setStudentScores] = useState<{ [studentId: string]: string }>({});
  
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Grading Modal / State (legacy — kept for backward compat with other tabs)
  const [selectedStudentForGrading, setSelectedStudentForGrading] = useState<typeof INITIAL_ASSIGNED_STUDENTS[0] | null>(null);
  const [gradeScoreInput, setGradeScoreInput] = useState('');
  const [gradeCompetencyInput, setGradeCompetencyInput] = useState<CompetencyLevel>('Highly Competent');
  
  // Recommendation state
  const [recommendedStudents, setRecommendedStudents] = useState<string[]>(['REG-2026-005', 'REG-2026-002']);

  // ── Assessment handlers ───────────────────────────────────────────────────────

  // Sync studentsList grades whenever assessments change
  const syncStudentGrades = (updated: PracticalAssessment[]) => {
    setStudentsList(prev => prev.map(s => {
      const mine = updated.filter(a => a.studentId === s.id);
      if (!mine.length) return s;
      const avg = avgScore(mine);
      return { ...s, lastGrade: avg, competency: scoreToCompetency(avg) };
    }));
  };

  /** Grades: add one assessment for one student (the form opens over the page / grades panel). */
  const handleOpenAddAssessment = (studentId: string) => {
    setAssessmentModal({ open: true, form: { ...EMPTY_FORM, id: null, date: todayLocal() } });
    setGradingStudentId(studentId);
  };

  // The Assessments page (sidebar) adds one assessment for many students at once; other pages'
  // buttons open it and jump to that student's score box.
  const [focusScoreFor, setFocusScoreFor] = useState<string | null>(null);
  const goToAssessments = (studentId?: string) => {
    setFocusScoreFor(studentId ?? null);
    setGradeTab('roster'); // close the grades panel
    setQuickAssessmentForm(prev => (prev.date ? prev : { ...prev, date: todayLocal() }));
    setActiveTab('addassessment');
  };
  useEffect(() => {
    if (activeTab !== 'addassessment' || !focusScoreFor) return;
    const t = window.setTimeout(() => {
      const input = document.getElementById(`assessment-score-${focusScoreFor}`) as HTMLInputElement | null;
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(t);
  }, [activeTab, focusScoreFor]);

  const handleOpenEditAssessment = (a: PracticalAssessment) => {
    setAssessmentModal({
      open: true,
      form: {
        id: a.id,
        unit: a.unit,
        date: a.date,
        score: String(a.score),
        maxScore: String(a.maxScore),
        notes: a.notes,
      },
    });
    setGradingStudentId(a.studentId);
  };

  const handleSaveAssessment = async () => {
    const { id, date, score, maxScore, notes } = assessmentModal.form;
    const unit = assessmentModal.form.unit.trim();
    const numMax   = Math.max(1, Number(maxScore) || 100);
    const numScore = Math.min(numMax, Math.max(0, Number(score)));
    if (!unit || !date || score === '') return;

    if (live) {
      setSavingAssessment(true);
      try {
        let updated: PracticalAssessment[];
        if (id) {
          const saved = toAssessment(await updateAssessment(id, { unit, date, score: numScore, maxScore: numMax, notes }));
          updated = assessments.map(a => (a.id === id ? saved : a));
        } else {
          const [saved] = await createAssessments({ unit, date, maxScore: numMax, notes, scores: [{ studentId: gradingStudentId!, score: numScore }] });
          updated = [toAssessment(saved), ...assessments];
        }
        setAssessments(updated);
        syncStudentGrades(updated);
        setAssessmentModal({ open: false, form: EMPTY_FORM });
      } catch (e) {
        alert(apiErrorText(e, 'Could not save the assessment.'));
      } finally {
        setSavingAssessment(false);
      }
      return;
    }

    let updated: PracticalAssessment[];
    if (id) {
      // Edit existing
      updated = assessments.map(a =>
        a.id === id
          ? { ...a, unit, date, score: numScore, maxScore: numMax, notes }
          : a
      );
    } else {
      // Add new
      const newAssessment: PracticalAssessment = {
        id: `asmnt-${Date.now()}`,
        studentId: gradingStudentId!,
        unit,
        date,
        score: numScore,
        maxScore: numMax,
        notes,
        gradedBy: INSTRUCTOR_DATA.name,
      };
      updated = [...assessments, newAssessment];
    }

    setAssessments(updated);
    syncStudentGrades(updated);
    setAssessmentModal({ open: false, form: EMPTY_FORM });
  };

  const handleDeleteAssessment = async (id: string) => {
    if (live) {
      try {
        await deleteAssessment(id);
      } catch (e) {
        alert(apiErrorText(e, 'Could not delete the assessment.'));
        return;
      }
    }
    const updated = assessments.filter(a => a.id !== id);
    setAssessments(updated);
    syncStudentGrades(updated);
    setDeleteConfirmId(null);
  };

  const handleFormChange = (field: keyof typeof EMPTY_FORM, value: string) => {
    setAssessmentModal(prev => {
      const form = { ...prev.form, [field]: value };
      if (field === 'maxScore') {
        form.maxScore = cleanMaxScore(value);
        if (form.maxScore) form.score = cleanScore(form.score, form.maxScore);
      }
      if (field === 'score') form.score = cleanScore(value, form.maxScore);
      return { ...prev, form };
    });
  };
  
  // Quick assessment form handler (bulk entry)
  const handleQuickFormChange = (field: keyof typeof quickAssessmentForm, value: string) => {
    if (field === 'maxScore') {
      const max = cleanMaxScore(value);
      setQuickAssessmentForm(prev => ({ ...prev, maxScore: max }));
      if (max) {
        setStudentScores(prev => Object.fromEntries(Object.entries(prev).map(([id, sc]) => [id, cleanScore(sc, max)])));
      }
      return;
    }
    setQuickAssessmentForm(prev => ({ ...prev, [field]: value }));
  };

  const handleStudentScoreChange = (studentId: string, score: string) => {
    setStudentScores(prev => ({ ...prev, [studentId]: cleanScore(score, quickAssessmentForm.maxScore) }));
  };
  
  /** Saves the Assessments page; true when it was saved. */
  const handleSaveQuickAssessment = async (): Promise<boolean> => {
    const { date, maxScore, notes } = quickAssessmentForm;
    const unit = quickAssessmentForm.unit.trim();

    if (!unit || !date) {
      alert('Please fill in unit and date');
      return false;
    }
    
    const numMax = Math.max(1, Number(maxScore) || 100);
    const newAssessments: PracticalAssessment[] = [];
    
    // Create assessment for each student who has a score entered
    Object.entries(studentScores).forEach(([studentId, score]) => {
      if (score && score.trim() !== '') {
        const numScore = Math.min(numMax, Math.max(0, Number(score)));
        newAssessments.push({
          id: `asmnt-${Date.now()}-${studentId}`,
          studentId,
          unit,
          date,
          score: numScore,
          maxScore: numMax,
          notes,
          gradedBy: INSTRUCTOR_DATA.name,
        });
      }
    });
    
    if (newAssessments.length === 0) {
      alert('Please enter at least one score');
      return false;
    }

    let saved = newAssessments;
    if (live) {
      setSavingAssessment(true);
      try {
        saved = (await createAssessments({
          unit, date, maxScore: numMax, notes,
          scores: newAssessments.map(a => ({ studentId: a.studentId, score: a.score })),
        })).map(toAssessment);
      } catch (e) {
        alert(apiErrorText(e, 'Could not save the assessments.'));
        return false;
      } finally {
        setSavingAssessment(false);
      }
    }

    const updated = [...assessments, ...saved];
    setAssessments(updated);
    syncStudentGrades(updated);
    
    // Reset form
    setQuickAssessmentForm({
      unit: '',
      date: todayLocal(),
      maxScore: '100',
      notes: '',
    });
    setStudentScores({});
    return true;
  };

  // Search filtered list
  const filteredStudents = studentsList.filter(s => {
    const matchSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchShift = selectedShiftFilter === 'All' || s.shift === selectedShiftFilter;
    return matchSearch && matchShift;
  });

  // Action handlers
  const handleMarkAttendance = (id: string, status: 'Present' | 'Absent' | 'Late') => {
    setStudentsList(prev => prev.map(s => s.id === id ? { ...s, todayAttendance: status } : s));
  };

  const handleSaveGrade = () => {
    // Legacy handler kept for any remaining references — new grade system uses handleSaveAssessment
    setSelectedStudentForGrading(null);
  };


  const toggleRecommendation = (id: string) => {
    if (recommendedStudents.includes(id)) {
      setRecommendedStudents(prev => prev.filter(item => item !== id));
    } else {
      setRecommendedStudents(prev => [...prev, id]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-base)]/95 backdrop-blur-md flex flex-col font-sans text-[var(--text-primary)] overflow-hidden">
      {/* Top Bar Header */}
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
                Instructor Portal
              </span>
            </h1>
            <p className="hidden sm:block text-[11px] text-[var(--text-secondary)] truncate">
              ደሬ የሴቶች እና የወንዶች የውበት ሙያ ማሰልጠኛ ተቋም
            </p>
          </div>
        </div>

        {/* Top Actions */}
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

      {/* Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar Navigation */}
        <SidebarBackdrop open={sidebar.open} onClose={sidebar.close} />
        <MobileTabBar
          items={[
            { id: 'overview', label: 'Overview', icon: <UserCheck /> },
            { id: 'schedule', label: 'Timetable', icon: <Calendar /> },
            { id: 'attendance', label: 'Attendance', icon: <CalendarCheck /> },
            { id: 'grades', label: 'Grades', icon: <Award /> },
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
              <UserCheck className="w-4 h-4" />
              <span>Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('schedule')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'schedule'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Timetable</span>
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
              <span className="ml-auto font-mono text-[10px] bg-hover px-2 py-0.5 rounded-full">{INSTRUCTOR_DATA.totalStudents}</span>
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
              onClick={() => setActiveTab('grades')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'grades'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>Grades</span>
            </button>

            <button
              onClick={() => goToAssessments()}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'addassessment'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Assessments</span>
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
              onClick={() => setActiveTab('reports')}
              className={`w-full px-3 py-2 rounded-md text-xs font-semibold flex items-center space-x-3 transition-all ${
                activeTab === 'reports'
                  ? 'bg-gold text-black shadow-md font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Reports</span>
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
            name={INSTRUCTOR_DATA.name}
            role="Instructor"
            photo={INSTRUCTOR_DATA.photo}
            active={activeTab === 'settings'}
            onOpenSettings={() => setActiveTab('settings')}
            onSignOut={onLogout}
          />
        </aside>

        {/* Right Main Content Panel */}
        <main className="flex-1 min-w-0 bg-[var(--bg-sidebar)] text-[var(--text-primary)] overflow-y-auto overflow-x-hidden p-3 sm:p-6 pb-24 sm:pb-24">
          {/* TAB 1: OVERVIEW */}
          {live && serverState.error && (
            <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 p-3 rounded-md border border-red-500/40 bg-red-500/10 text-xs text-[var(--text-primary)]">
              <span className="flex-1">{serverState.error}</span>
              <button onClick={() => { setServerState({ loading: true }); void loadFromServer(); }} className="font-bold text-gold-ink hover:underline">Try again</button>
            </div>
          )}
          {live && serverState.loading && (
            <p className="mb-4 text-xs text-[var(--text-muted)]">Loading your students and assessments…</p>
          )}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Header Banner */}
              <div className="p-6 rounded-lg bg-gradient-to-r from-[var(--bg-base)] via-[var(--bg-panel)] to-[var(--bg-base)] border border-gold/40 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="flex items-center space-x-5">
                  <img src={INSTRUCTOR_DATA.photo} alt={INSTRUCTOR_DATA.name} className="w-16 h-16 rounded-md object-cover border-2 border-gold shrink-0" />
                  <div>
                    <div className="inline-flex items-center space-x-2 text-gold-ink text-xs font-mono font-bold uppercase mb-1">
                      <span>Welcome back, {INSTRUCTOR_DATA.name}</span>
                    </div>
                    <h2 className="text-xl font-serif font-bold text-[var(--text-primary)]">{INSTRUCTOR_DATA.title}</h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">{INSTRUCTOR_DATA.officeRoom}{assignedPrograms.length ? ` • ${assignedPrograms.map(p => p.name).join(' & ')}` : ''}</p>
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  <button
                    onClick={() => setActiveTab('attendance')}
                    className="px-4 py-2.5 rounded-md bg-gold text-black font-bold text-xs shadow-lg hover:brightness-110 flex items-center space-x-2"
                  >
                    <CalendarCheck className="w-4 h-4" />
                    <span>Take Today's Attendance</span>
                  </button>
                </div>
              </div>

              {/* Quick Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Students" value={INSTRUCTOR_DATA.totalStudents} icon={<Users />} tone="gold" hint="Across 2 tracks" hintTone="neutral" />
                <StatCard label="Classes Today" value={TODAY_CLASSES.length} icon={<Calendar />} tone="info" hint="1 completed · 2 pending" hintTone="neutral" />
                <StatCard label="Attendance Due" value={INSTRUCTOR_DATA.pendingAttendance} icon={<CalendarCheck />} tone="warning" hint="Needs submission" />
                <StatCard label="Grades to Review" value={INSTRUCTOR_DATA.pendingGrades} icon={<Award />} tone="neutral" hint="Practical evaluations" />
              </div>

              {/* Today's Schedule List */}
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center justify-between">
                  <span>Today's Live Teaching Schedule</span>
                  <span className="text-xs font-mono text-gold-ink">August 05, 2026</span>
                </h3>

                <div className="space-y-3">
                  {TODAY_CLASSES.map((cls, i) => (
                    <div key={i} className="p-4 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-gold-ink font-mono">{cls.time} • {cls.room}</div>
                        <h4 className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">{cls.program}</h4>
                        <p className="text-[11px] text-[var(--text-secondary)] font-mono mt-0.5">{cls.shift} Shift • {cls.studentCount} Students Enrolled</p>
                      </div>

                      <div>
                        {cls.attendanceTaken ? (
                          <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-success text-xs font-bold inline-flex items-center space-x-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Attendance Submitted</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => setActiveTab('attendance')}
                            className="px-3.5 py-1.5 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110"
                          >
                            Mark Attendance
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="space-y-6">
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Weekly Faculty Timetable & Studio Allocations</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                        <th className="p-3">Day</th>
                        <th className="p-3">Morning Shift (8:30 - 12:30)</th>
                        <th className="p-3">Afternoon Shift (2:00 - 5:00)</th>
                        <th className="p-3">Evening / Support</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {WEEKLY_TIMETABLE.map((row, i) => (
                        <tr key={i} className="hover:bg-hover">
                          <td className="p-3 font-bold text-gold-ink font-serif">{row.day}</td>
                          <td className="p-3 text-[var(--text-primary)] font-semibold">{row.morning}</td>
                          <td className="p-3 text-[var(--text-secondary)]">{row.afternoon}</td>
                          <td className="p-3 text-[var(--text-secondary)] font-mono">{row.evening}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: STUDENTS */}
          {activeTab === 'students' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Assigned Student Roster</h2>
                  <p className="text-xs text-[var(--text-secondary)]">View progress and evaluate student competency for your active cohorts.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Search student by name or ID..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="bg-[var(--bg-input)] text-xs px-3 py-2 rounded-md border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-gold"
                  />
                  <button
                    onClick={() => exportToCSV('Assigned_Students_List', ['ID', 'Name', 'Course', 'Shift', 'Attendance', 'Competency'], filteredStudents.map(s => [s.id, s.name, s.course, s.shift, `${s.attendanceRate}%`, s.competency]))}
                    className="px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[var(--text-primary)] font-bold text-xs flex items-center space-x-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <SavePdfButton
                    build={() => ({
                      filename: 'Assigned_Students_List',
                      title: 'Assigned Student Roster',
                      subtitle: 'Students in your active cohorts',
                      headers: ['ID', 'Student Name', 'Program', 'Shift', 'Attendance', 'Competency'],
                      rows: filteredStudents.map(s => [s.id, s.name, s.course, s.shift, `${s.attendanceRate}%`, s.competency]),
                    })}
                  />
                </div>
              </div>

              <div className="bg-[var(--bg-panel)] rounded-lg border border-[var(--border-default)] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                      <th className="p-3">ID</th>
                      <th className="p-3">Student Name</th>
                      <th className="p-3">Course Program</th>
                      <th className="p-3">Shift</th>
                      <th className="p-3">Attendance</th>
                      <th className="p-3">Competency Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredStudents.map(s => (
                      <tr key={s.id} {...rowProps(() => setDetail({ kind: 'student', id: s.id }), { selected: detail?.kind === 'student' && detail.id === s.id, label: `${s.name}, view details` })}>
                        <td className="p-3 font-mono text-gold-ink font-bold">{s.id}</td>
                        <td className="p-3 font-semibold text-[var(--text-primary)]"><span className={rowTitleClass}>{s.name}</span></td>
                        <td className="p-3 text-[var(--text-secondary)]">{s.course}</td>
                        <td className="p-3 text-[var(--text-secondary)] font-mono">{s.shift}</td>
                        <td className="p-3 font-mono">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${s.attendanceRate < 75 ? 'bg-red-500/20 text-danger' : 'bg-emerald-500/20 text-success'}`}>
                            {s.attendanceRate}%
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full bg-hover text-[var(--text-primary)] text-[10px] font-bold">
                            {s.competency}
                          </span>
                        </td>
                        <td className="p-3 text-right cursor-default" {...stopRowClick}>
                          <button
                            onClick={() => {
                              setGradingStudentId(s.id);
                              setGradeTab('detail');
                              setActiveTab('grades');
                            }}
                            className="px-3 py-1 rounded-lg bg-gold text-black font-bold text-xs hover:brightness-110"
                          >
                            View Grades
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
                isEmbedded={true}
                role="instructor"
              />

              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-4">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Daily Practical Lab Attendance Entry</h2>
                    <p className="text-xs text-[var(--text-secondary)]">Mark student attendance for Morning Lab Session • August 05, 2026.</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                  <SavePdfButton
                    compact
                    build={() => ({
                      filename: 'Daily_Attendance',
                      title: 'Daily Practical Lab Attendance',
                      subtitle: `Roll call • ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`,
                      headers: ['ID', 'Student Name', 'Program', 'Shift', 'Today', 'Attendance Rate'],
                      rows: studentsList.map(s => [s.id, s.name, s.course, s.shift, s.todayAttendance, `${s.attendanceRate}%`]),
                    })}
                  />
                  <button onClick={handleSubmitFinalRollCall} className="px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20">
                    <UserCheck className="w-4 h-4" /> Submit Final Roll Call
                  </button>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {studentsList.map(s => (
                    <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-[var(--text-primary)]">{studentName(s.id, s.name)} <span className="font-mono text-gold-ink text-[10px]">({s.id})</span></div>
                        <div className="text-[10px] text-[var(--text-secondary)]">{s.course} • {s.shift} Shift</div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handleMarkAttendance(s.id, 'Present')}
                          className={`px-3 py-1 rounded-lg font-bold transition-all ${s.todayAttendance === 'Present' ? 'bg-emerald-500 text-black' : 'bg-[var(--bg-glass)] text-[var(--text-secondary)]'}`}
                        >
                          Present
                        </button>
                        <button
                          onClick={() => handleMarkAttendance(s.id, 'Late')}
                          className={`px-3 py-1 rounded-lg font-bold transition-all ${s.todayAttendance === 'Late' ? 'bg-amber-500 text-black' : 'bg-[var(--bg-glass)] text-[var(--text-secondary)]'}`}
                        >
                          Late
                        </button>
                        <button
                          onClick={() => handleMarkAttendance(s.id, 'Absent')}
                          className={`px-3 py-1 rounded-lg font-bold transition-all ${s.todayAttendance === 'Absent' ? 'bg-red-500 text-white' : 'bg-[var(--bg-glass)] text-[var(--text-secondary)]'}`}
                        >
                          Absent
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: GRADES */}
          {activeTab === 'grades' && (
            <div className="space-y-6">

              {/* ── Header row ── */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Practical Assessment Scores</h2>
                  <p className="text-xs text-[var(--text-secondary)]">Add, edit, or delete assessment records for each student you teach.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => exportToCSV(
                    'Practical_Assessments',
                    ['Student ID', 'Student Name', 'Unit', 'Date', 'Score', 'Max', 'Notes', 'Graded By'],
                    assessments.map(a => {
                      const s = studentsList.find(st => st.id === a.studentId);
                      return [a.studentId, s?.name ?? '', a.unit, a.date, String(a.score), String(a.maxScore), a.notes, a.gradedBy];
                    })
                  )}
                  className="px-3.5 py-2 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" /> Export All CSV
                </button>
                <SavePdfButton
                  build={() => {
                    const q = gradeSearchTerm.toLowerCase();
                    const list = studentsList.filter(s => s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q));
                    return {
                      filename: 'Grades_Summary',
                      title: 'Practical Assessment Scores',
                      subtitle: 'Average score and competency for each student',
                      headers: ['Student ID', 'Student', 'Program', 'Avg Score', 'Assessments', 'Attendance', 'Competency'],
                      rows: list.map(s => {
                        const mine = assessments.filter(a => a.studentId === s.id);
                        const avg = mine.length ? avgScore(mine) : s.lastGrade;
                        return [s.id, s.name, s.course, `${avg}%`, mine.length, `${s.attendanceRate}%`, scoreToCompetency(avg)];
                      }),
                    };
                  }}
                />
                </div>
              </div>

              {/* ── Roster view: one card per student ── */}
              {/* Students' grades; a student's assessment records open in the half-page panel. */}
              {(
                <>
                  {/* Search and View Toggle */}
                  <div className="flex items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-xs">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        value={gradeSearchTerm}
                        onChange={e => setGradeSearchTerm(e.target.value)}
                        placeholder="Search student name or ID…"
                        className="w-full pl-9 pr-3 py-2 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-gold"
                      />
                    </div>

                    {/* View Mode Toggle */}
                    <LayoutToggle value={gradeViewMode} onChange={setGradeViewMode} />
                  </div>

                  {/* Cards View */}
                  {gradeViewMode === 'cards' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {studentsList
                      .filter(s =>
                        s.name.toLowerCase().includes(gradeSearchTerm.toLowerCase()) ||
                        s.id.toLowerCase().includes(gradeSearchTerm.toLowerCase())
                      )
                      .map(s => {
                        const mine = assessments.filter(a => a.studentId === s.id);
                        const avg  = mine.length ? avgScore(mine) : s.lastGrade;
                        const comp = scoreToCompetency(avg);
                        const compColor =
                          comp === 'Highly Competent'      ? 'text-success bg-emerald-500/10 border-emerald-500/30' :
                          comp === 'Competent'             ? 'text-gold-ink   bg-gold/10   border-gold/30'   :
                                                            'text-danger      bg-red-500/10      border-red-500/30';
                        return (
                          <div key={s.id} className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4 flex flex-col">
                            {/* Student header */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-[var(--text-primary)] text-sm leading-tight">{studentName(s.id, s.name)}</div>
                                <div className="text-[10px] font-mono text-gold-ink mt-0.5">{s.id}</div>
                                <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">{s.course} · {s.shift} Shift</div>
                              </div>
                              <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-bold font-mono ${compColor}`}>
                                {comp === 'Highly Competent' ? '🥇' : comp === 'Competent' ? '🥈' : '🥉'} {comp}
                              </span>
                            </div>

                            {/* Score summary */}
                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="p-2 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)]">
                                <div className="text-lg font-mono font-bold text-gold-ink">{avg}%</div>
                                <div className="text-[9px] text-[var(--text-muted)] uppercase tracking-wide">Avg Score</div>
                              </div>
                              <div className="p-2 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)]">
                                <div className="text-lg font-mono font-bold text-[var(--text-primary)]">{mine.length}</div>
                                <div className="text-[9px] text-[var(--text-muted)] uppercase tracking-wide">Assessments</div>
                              </div>
                              <div className="p-2 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)]">
                                <div className={`text-lg font-mono font-bold ${s.attendanceRate >= 75 ? 'text-success' : 'text-danger'}`}>{s.attendanceRate}%</div>
                                <div className="text-[9px] text-[var(--text-muted)] uppercase tracking-wide">Attendance</div>
                              </div>
                            </div>

                            {/* Latest assessment preview */}
                            {mine.length > 0 && (() => {
                              const latest = [...mine].sort((a, b) => b.date.localeCompare(a.date))[0];
                              return (
                                <div className="p-2.5 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)] text-[11px] space-y-0.5">
                                  <div className="font-semibold text-[var(--text-primary)] truncate">{latest.unit}</div>
                                  <div className="flex items-center justify-between text-[var(--text-muted)] font-mono">
                                    <span>{latest.date}</span>
                                    <span className="font-bold text-success">{latest.score}/{latest.maxScore}</span>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Actions */}
                            <div className="flex gap-2 mt-auto pt-1">
                              <button
                                onClick={() => { setGradingStudentId(s.id); setGradeTab('detail'); }}
                                className="flex-1 py-2 rounded-md border border-[var(--border-default)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-gold/50 transition-all flex items-center justify-center gap-1.5"
                              >
                                <TrendingUp className="w-3.5 h-3.5" /> View All ({mine.length})
                              </button>
                              <button
                                onClick={() => handleOpenAddAssessment(s.id)}
                                className="flex-1 py-2 rounded-md bg-gold text-black text-xs font-bold hover:brightness-110 transition-all flex items-center justify-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Score
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                  )}

                  {/* Rows View - Table Format */}
                  {gradeViewMode === 'table' && (
                    <div className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-default)]">
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide">Student</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide text-center hidden xl:table-cell">ID</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide">Course</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide text-center">Avg Score</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide text-center hidden xl:table-cell">Assessments</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide text-center">Attendance</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide text-center">Status</th>
                            <th className="p-3 text-[10px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wide text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {studentsList
                            .filter(s =>
                              s.name.toLowerCase().includes(gradeSearchTerm.toLowerCase()) ||
                              s.id.toLowerCase().includes(gradeSearchTerm.toLowerCase())
                            )
                            .map(s => {
                              const mine = assessments.filter(a => a.studentId === s.id);
                              const avg  = mine.length ? avgScore(mine) : s.lastGrade;
                              const comp = scoreToCompetency(avg);
                              const compColor =
                                comp === 'Highly Competent'      ? 'text-success bg-emerald-500/10 border-emerald-500/30' :
                                comp === 'Competent'             ? 'text-gold-ink   bg-gold/10   border-gold/30'   :
                                                                  'text-danger      bg-red-500/10      border-red-500/30';
                              return (
                                <tr key={s.id} {...rowProps(() => { setGradingStudentId(s.id); setGradeTab('detail'); }, { label: `${s.name}, view grades`, className: 'border-b border-[var(--border-subtle)]' })}>
                                  <td className="p-3">
                                    <div className="font-bold text-[var(--text-primary)] text-sm">{studentName(s.id, s.name)}</div>
                                    <div className="text-[10px] text-[var(--text-secondary)]">{s.shift} Shift</div>
                                  </td>
                                  <td className="p-3 text-center hidden xl:table-cell">
                                    <span className="font-mono text-gold-ink text-xs font-bold">{s.id}</span>
                                  </td>
                                  <td className="p-3">
                                    <span className="text-[var(--text-secondary)] text-xs">{s.course}</span>
                                  </td>
                                  <td className="p-3 text-center">
                                    <span className="font-mono font-bold text-gold-ink text-base">{avg}%</span>
                                  </td>
                                  <td className="p-3 text-center hidden xl:table-cell">
                                    <span className="font-mono text-[var(--text-primary)]">{mine.length}</span>
                                  </td>
                                  <td className="p-3 text-center">
                                    <span className={`font-mono font-bold ${s.attendanceRate >= 75 ? 'text-success' : 'text-danger'}`}>
                                      {s.attendanceRate}%
                                    </span>
                                  </td>
                                  <td className="p-3 text-center">
                                    <span className={`px-2 py-1 rounded-full border text-[10px] font-bold ${compColor}`}>
                                      {comp}
                                    </span>
                                  </td>
                                  <td className="p-3 cursor-default" {...stopRowClick}>
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        onClick={() => { setGradingStudentId(s.id); setGradeTab('detail'); }}
                                        className="px-3 py-1.5 rounded-lg border border-[var(--border-default)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-gold/50 transition-all flex items-center gap-1"
                                      >
                                        <TrendingUp className="w-3 h-3" /> View
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* ── Detail view: all assessments for one student ── */}
              {(() => {
                const s = gradeTab === 'detail' ? studentsList.find(st => st.id === gradingStudentId) : undefined;
                const closeGrades = () => setGradeTab('roster');
                return (
                  <DetailPanel open={!!s} onClose={closeGrades} label={s ? `Grades for ${s.name}` : 'Grades'}>
                    {s && (() => {
                const mine = assessments
                  .filter(a => a.studentId === s.id)
                  .sort((a, b) => b.date.localeCompare(a.date));
                const avg  = mine.length ? avgScore(mine) : s.lastGrade;
                const comp = scoreToCompetency(avg);

                return (
                  <>
                  <DetailHeader
                    icon={s.name.charAt(0)}
                    eyebrow={`${s.id} · ${s.course}`}
                    title={s.name}
                    badge={
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-xs font-mono font-bold text-gold-ink bg-gold/10 border border-gold/30 px-2.5 py-0.5 rounded-full">
                          Avg: {avg}%
                        </span>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          avg >= 90 ? 'text-success bg-emerald-500/10 border-emerald-500/30'
                          : avg >= 75 ? 'text-gold-ink bg-gold/10 border-gold/30'
                          : 'text-danger bg-red-500/10 border-red-500/30'}`}>
                          {comp}
                        </span>
                      </div>
                    }
                    onClose={closeGrades}
                  />
                  <DetailBody>

                    {/* Score progress bar */}
                    <div className="p-4 rounded-md bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-2">
                      <div className="flex justify-between text-xs font-mono mb-1">
                        <span className="text-[var(--text-secondary)]">Overall Progress</span>
                        <span className="font-bold text-gold-ink">{avg}% / 100%</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[var(--bg-glass)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${avg >= 90 ? 'bg-emerald-400' : avg >= 75 ? 'bg-gold' : 'bg-red-400'}`}
                          style={{ width: `${avg}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-[var(--text-muted)] font-mono">
                        <span>0%</span>
                        <span className="text-warning">75% required</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Add button + table */}
                    <div className="p-5 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="font-serif font-bold text-[var(--text-primary)] text-sm">
                          Assessment Records <span className="text-[var(--text-muted)] font-mono font-normal text-xs">({mine.length})</span>
                        </h4>
                        <div className="flex items-center gap-2">
                        {mine.length > 0 && (
                          <SavePdfButton
                            compact
                            build={() => ({
                              filename: `Assessments_${s.id}`,
                              title: `Assessment Records: ${s.name}`,
                              subtitle: `${s.id} • ${s.course}`,
                              headers: ['Unit / Module', 'Date', 'Score', 'Result', 'Notes', 'Graded By'],
                              rows: mine.map(a => {
                                const pct = Math.round((a.score / a.maxScore) * 100);
                                return [a.unit, a.date, `${a.score}/${a.maxScore} (${pct}%)`, scoreToCompetency(pct), a.notes, a.gradedBy];
                              }),
                            })}
                          />
                        )}
                        <button
                          onClick={() => handleOpenAddAssessment(s.id)}
                          className="px-3.5 py-2 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Assessment
                        </button>
                        </div>
                      </div>

                      {mine.length === 0 ? (
                        <div className="py-10 text-center text-[var(--text-muted)] text-sm">
                          No assessments recorded yet. Click <strong className="text-gold-ink">Add Assessment</strong> to add this student's first one.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)] font-mono text-[10px] uppercase">
                                <th className="py-2.5 px-3">Unit / Module</th>
                                <th className="py-2.5 px-3">Date</th>
                                <th className="py-2.5 px-3 text-center">Score</th>
                                <th className="py-2.5 px-3 text-center">Grade</th>
                                <th className="py-2.5 px-3 hidden md:table-cell">Notes</th>
                                <th className="py-2.5 px-3 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-subtle)]">
                              {mine.map(a => {
                                const pct = Math.round((a.score / a.maxScore) * 100);
                                const barColor = pct >= 90 ? 'bg-emerald-400' : pct >= 75 ? 'bg-gold' : 'bg-red-400';
                                const textColor = pct >= 90 ? 'text-success' : pct >= 75 ? 'text-gold-ink' : 'text-danger';
                                return (
                                  <tr key={a.id} {...rowProps(() => setDetail({ kind: 'assessment', id: a.id }), { selected: detail?.kind === 'assessment' && detail.id === a.id, label: `${a.unit} assessment, view details` })}>
                                    <td className="py-3 px-3 font-semibold text-[var(--text-primary)] max-w-[200px]">
                                      <div className="truncate"><span className={rowTitleClass}>{a.unit}</span></div>
                                      <div className="text-[10px] text-[var(--text-muted)] font-mono">by {a.gradedBy}</div>
                                    </td>
                                    <td className="py-3 px-3 font-mono text-[var(--text-secondary)] whitespace-nowrap">{a.date}</td>
                                    <td className="py-3 px-3 text-center">
                                      <div className="flex flex-col items-center gap-1">
                                        <span className={`font-mono font-bold text-sm ${textColor}`}>{a.score}<span className="text-[10px] text-[var(--text-muted)]">/{a.maxScore}</span></span>
                                        <div className="w-16 h-1.5 rounded-full bg-[var(--bg-glass)] overflow-hidden">
                                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-3 px-3 text-center">
                                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                        pct >= 90 ? 'bg-emerald-500/10 text-success border-emerald-500/30' :
                                        pct >= 75 ? 'bg-gold/10 text-gold-ink border-gold/30' :
                                                    'bg-red-500/10 text-danger border-red-500/30'
                                      }`}>
                                        {scoreToCompetency(pct)}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 text-[var(--text-muted)] hidden md:table-cell max-w-[220px]">
                                      <span className="line-clamp-2 italic text-[11px]">{a.notes || '—'}</span>
                                    </td>
                                    <td className="py-3 px-3 text-right cursor-default" {...stopRowClick}>
                                      <div className="flex items-center justify-end gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
                                        <button
                                          onClick={() => handleOpenEditAssessment(a)}
                                          className="p-1.5 rounded-lg border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-gold-ink hover:border-gold/50 transition-all"
                                          title="Edit"
                                        >
                                          <Edit className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          onClick={() => setDeleteConfirmId(a.id)}
                                          className="p-1.5 rounded-lg border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-danger hover:border-red-500/40 transition-all"
                                          title="Delete"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </DetailBody>
                  </>
                );
                    })()}
                  </DetailPanel>
                );
              })()}
            </div>
          )}

          {/* TAB 6: ADD ASSESSMENT - Bulk Entry for All Students */}
          {activeTab === 'addassessment' && (
            <div className="max-w-6xl mx-auto space-y-6">
              {/* Assessment Details Card */}
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] border border-gold/50 shadow-lg space-y-5">
                <div className="border-b border-[var(--border-default)] pb-4">
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
                    <Plus className="w-5 h-5 text-gold-ink" />
                    Add Assessment for All Students
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">Enter assessment details once, then add scores for each student</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Unit */}
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">
                      Practical Unit / Module *
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      maxLength={150}
                      value={quickAssessmentForm.unit}
                      onChange={e => handleQuickFormChange('unit', e.target.value)}
                      placeholder="Write the unit or module, e.g. Bridal Updo Practical"
                      className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none"
                    />
                  </div>

                  {/* Date */}
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">
                      Assessment Date *
                    </label>
                    <input
                      type="date"
                      value={quickAssessmentForm.date}
                      onChange={e => handleQuickFormChange('date', e.target.value)}
                      className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none"
                    />
                  </div>

                  {/* Max Score */}
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">
                      Max Score
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1" max={MAX_SCORE_LIMIT}
                      value={quickAssessmentForm.maxScore}
                      onBlur={() => { if (!quickAssessmentForm.maxScore) handleQuickFormChange('maxScore', '100'); }}
                      onChange={e => handleQuickFormChange('maxScore', e.target.value)}
                      className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">
                    General Notes / Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={quickAssessmentForm.notes}
                    onChange={e => handleQuickFormChange('notes', e.target.value)}
                    placeholder="e.g. Practical assessment conducted in lab environment…"
                    className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none resize-none placeholder-[var(--text-muted)]"
                  />
                </div>
              </div>

              {/* Student Scores Card */}
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
                  <div>
                    <h3 className="font-bold text-[var(--text-primary)] text-sm">Enter Scores for Each Student</h3>
                    <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">Leave blank to skip a student</p>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] font-mono">
                    {Object.values(studentScores).filter(s => s && s.trim() !== '').length} / {studentsList.length} entered
                  </div>
                </div>

                {/* Student Score Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {studentsList.map(student => {
                    const score = studentScores[student.id] || '';
                    const scoreNum = score ? Number(score) : 0;
                    const scorePct = percentOf(scoreNum, quickAssessmentForm.maxScore);
                    const hasScore = score && score.trim() !== '';
                    return (
                      <div key={student.id} className={`p-3 rounded-md bg-[var(--bg-glass)] border space-y-2 transition-colors ${focusScoreFor === student.id ? 'border-gold ring-1 ring-gold/40' : 'border-[var(--border-subtle)]'}`}>
                        {/* Student Info */}
                        <div className="flex items-start gap-2">
                          <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center text-gold-ink font-bold text-xs shrink-0">
                            {student.name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-[var(--text-primary)] text-xs truncate">{studentName(student.id, student.name)}</div>
                            <div className="text-[9px] text-[var(--text-muted)] font-mono">{student.id}</div>
                            <div className="text-[9px] text-[var(--text-secondary)]">{student.course}</div>
                          </div>
                        </div>

                        {/* Score Input */}
                        <div className="relative">
                          <input
                            id={`assessment-score-${student.id}`}
                            aria-label={`Score for ${student.name}`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max={quickAssessmentForm.maxScore || 100}
                            step="0.5"
                            value={score}
                            onChange={e => handleStudentScoreChange(student.id, e.target.value)}
                            placeholder={`0 – ${quickAssessmentForm.maxScore || 100}`}
                            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-sm text-[var(--text-primary)] font-mono outline-none"
                          />
                          {hasScore && (
                            <div className="mt-1.5 flex items-center justify-between text-[9px]">
                              <span className={`font-bold font-mono ${
                                scorePct >= 90 ? 'text-success' :
                                scorePct >= 75 ? 'text-gold-ink' :
                                'text-danger'
                              }`}>
                                {scorePct >= 90 ? '🥇 Highly' : scorePct >= 75 ? '🥈 Competent' : '🥉 Developing'}
                              </span>
                              <span className="text-[var(--text-muted)]">
                                {scoreNum}/{quickAssessmentForm.maxScore || 100} · {scorePct}%
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setActiveTab('grades');
                    setQuickAssessmentForm({
                      unit: '',
                      date: todayLocal(),
                      maxScore: '100',
                      notes: '',
                    });
                    setStudentScores({});
                  }}
                  className="flex-1 py-3 rounded-md border border-[var(--border-default)] text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={() => { void handleSaveQuickAssessment().then(ok => { if (ok) setActiveTab('grades'); }); }}
                  disabled={savingAssessment || !quickAssessmentForm.unit.trim() || !quickAssessmentForm.date || Object.values(studentScores).filter(s => s && s.trim() !== '').length === 0}
                  className="flex-1 py-3 rounded-md bg-gold text-black font-bold text-sm hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  <Star className="w-4 h-4" />
                  Save All Assessments ({Object.values(studentScores).filter(s => s && s.trim() !== '').length})
                </button>
              </div>
            </div>
          )}

          {/* TAB 8: SETTINGS */}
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
                      Instructor Profile
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">View your faculty information</p>
                  </div>
                </div>

                <div className="flex items-center space-x-4">
                  <img src={INSTRUCTOR_DATA.photo} alt={INSTRUCTOR_DATA.name} className="w-20 h-20 rounded-md object-cover border-2 border-gold" />
                  <div>
                    <div className="text-base font-bold text-[var(--text-primary)]">{INSTRUCTOR_DATA.name}</div>
                    <div className="text-xs text-gold-ink font-mono">{INSTRUCTOR_DATA.id}</div>
                    <div className="text-xs text-[var(--text-secondary)]">{INSTRUCTOR_DATA.title}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Full Name</label>
                    <input type="text" readOnly value={INSTRUCTOR_DATA.name} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Amharic Name</label>
                    <input type="text" readOnly value={INSTRUCTOR_DATA.amharicName} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] font-serif cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Phone Number</label>
                    <input type="text" readOnly value={INSTRUCTOR_DATA.phone} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Email Address</label>
                    <input type="text" readOnly value={INSTRUCTOR_DATA.email} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[var(--text-secondary)] font-mono text-[10px] uppercase font-bold">Office & Studio</label>
                    <input type="text" readOnly value={INSTRUCTOR_DATA.officeRoom} className="w-full mt-1 p-3 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-not-allowed opacity-75" />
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

          {/* TAB 9: PROGRAMS */}
          {activeTab === 'programs' && (
            <div className="space-y-6">
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Assigned Vocational Training Tracks</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {assignedPrograms.map(p => (
                    <div key={p.id} className="p-5 rounded-md bg-inset border border-gold/30 space-y-2">
                      <span className="px-2 py-0.5 rounded-full bg-gold/20 text-gold-ink font-mono text-[10px] font-bold">
                        Active Track
                      </span>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">{p.name} <span className="text-xs font-normal text-[var(--text-muted)]">({p.duration})</span></h3>
                      <p className="text-xs text-[var(--text-secondary)]">{p.description}</p>
                    </div>
                  ))}
                  {!assignedPrograms.length && (
                    <p className="text-xs text-[var(--text-muted)] md:col-span-2">
                      You are not the lead instructor of any program yet. The admin sets this on the Programs page.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 10: REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="p-6 rounded-lg bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Faculty Analytics & Performance Summary</h2>
                  <button
                    onClick={() => exportToCSV('Faculty_Performance_Report', ['Metric', 'Value'], [['Total Students', '120'], ['Average Attendance', '91%'], ['Competency Pass Rate', '95%']])}
                    className="px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[var(--text-primary)] font-bold text-xs flex items-center space-x-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Report</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Average Cohort Grade</div>
                    <div className="text-2xl font-mono font-bold text-gold-ink mt-1">91.4%</div>
                  </div>
                  <div className="p-4 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Completion Rate</div>
                    <div className="text-2xl font-mono font-bold text-success mt-1">95%</div>
                  </div>
                  <div className="p-4 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Total Lab Hours Completed</div>
                    <div className="text-2xl font-mono font-bold text-[var(--text-primary)] mt-1">340 Hrs</div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* ── Add / Edit Assessment Modal ── */}
      <AnimatePresence>
        {assessmentModal.open && gradingStudentId && (() => {
          const s = studentsList.find(st => st.id === gradingStudentId);
          const isEdit = !!assessmentModal.form.id;
          const f = assessmentModal.form;
          const scoreNum = Number(f.score);
          const scorePct = percentOf(scoreNum, f.maxScore);
          const isValid = f.unit.trim() && f.date && f.score !== '' && Number(f.maxScore) >= 1 && scoreNum >= 0 && scoreNum <= Number(f.maxScore);
          return (
            <div className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 10 }}
                animate={{ scale: 1,    opacity: 1, y: 0  }}
                exit={{   scale: 0.95, opacity: 0, y: 10  }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className="bg-[var(--bg-surface)] border border-gold/50 rounded-lg shadow-2xl w-full max-w-lg overflow-hidden"
              >
                {/* Header */}
                <div className="bg-[var(--bg-panel)] px-6 py-4 border-b border-[var(--border-default)] flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-serif font-bold text-[var(--text-primary)] text-base leading-tight">
                      {isEdit ? 'Edit Assessment' : 'New Practical Assessment'}
                    </h3>
                    <p className="text-[11px] text-gold-ink font-mono mt-0.5">
                      {s?.name} · {s?.id}
                    </p>
                  </div>
                  <button
                    onClick={() => setAssessmentModal({ open: false, form: EMPTY_FORM })}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)] transition-all shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4">

                  {/* Unit */}
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5">
                      Practical Unit / Module *
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      maxLength={150}
                      value={f.unit}
                      onChange={e => handleFormChange('unit', e.target.value)}
                      placeholder="Write the unit or module, e.g. Bridal Updo Practical"
                      className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none"
                    />
                  </div>

                  {/* Date + Max Score row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5">
                        Assessment Date *
                      </label>
                      <input
                        type="date"
                        value={f.date}
                        onChange={e => handleFormChange('date', e.target.value)}
                        className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5">
                        Max Score
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1" max={MAX_SCORE_LIMIT}
                        value={f.maxScore}
                        onBlur={() => { if (!f.maxScore) handleFormChange('maxScore', '100'); }}
                        onChange={e => handleFormChange('maxScore', e.target.value)}
                        className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none font-mono"
                      />
                    </div>
                  </div>

                  {/* Score with live badge */}
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5">
                      Score Achieved *
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={f.maxScore || 100}
                        step="0.5"
                        value={f.score}
                        onChange={e => handleFormChange('score', e.target.value)}
                        placeholder={`0 – ${f.maxScore || 100}`}
                        className="flex-1 px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-sm text-[var(--text-primary)] font-mono outline-none"
                      />
                      {f.score !== '' && (
                        <span className={`shrink-0 px-3 py-1.5 rounded-md border text-xs font-bold font-mono ${
                          scorePct >= 90 ? 'bg-emerald-500/10 text-success border-emerald-500/30' :
                          scorePct >= 75 ? 'bg-gold/10 text-gold-ink border-gold/30' :
                                          'bg-red-500/10 text-danger border-red-500/30'
                        }`}>
                          {scorePct >= 90 ? '🥇 Highly Competent' : scorePct >= 75 ? '🥈 Competent' : '🥉 Developing'}
                        </span>
                      )}
                    </div>
                    {/* Mini progress bar */}
                    {f.score !== '' && (
                      <div className="mt-2 w-full h-1.5 rounded-full bg-[var(--bg-glass)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${scorePct >= 90 ? 'bg-emerald-400' : scorePct >= 75 ? 'bg-gold' : 'bg-red-400'}`}
                          style={{ width: `${Math.min(100, scorePct)}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5">
                      Instructor Notes / Remarks
                    </label>
                    <textarea
                      rows={3}
                      value={f.notes}
                      onChange={e => handleFormChange('notes', e.target.value)}
                      placeholder="e.g. Student showed excellent technique but needs to work on timing…"
                      className="w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] focus:border-gold text-xs text-[var(--text-primary)] outline-none resize-none placeholder-[var(--text-muted)]"
                    />
                  </div>
                </div>

                {/* Footer */}
                <div className="px-6 pb-6 flex gap-3">
                  <button
                    onClick={() => setAssessmentModal({ open: false, form: EMPTY_FORM })}
                    className="flex-1 py-2.5 rounded-md border border-[var(--border-default)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => void handleSaveAssessment()}
                    disabled={!isValid || savingAssessment}
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1.5"
                  >
                    <Star className="w-3.5 h-3.5" />
                    {isEdit ? 'Save Changes' : 'Save Assessment'}
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ── Delete Confirm Dialog ── */}
      <AnimatePresence>
        {deleteConfirmId && (() => {
          const target = assessments.find(a => a.id === deleteConfirmId);
          const student = studentsList.find(s => s.id === target?.studentId);
          return (
            <div className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1,    opacity: 1 }}
                exit={{   scale: 0.92, opacity: 0 }}
                transition={{ type: 'spring', damping: 20 }}
                className="bg-[var(--bg-surface)] border border-red-500/40 rounded-lg shadow-2xl w-full max-w-sm p-6 space-y-5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-md bg-red-500/10 border border-red-500/30 flex items-center justify-center shrink-0">
                    <AlertCircle className="w-5 h-5 text-danger" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--text-primary)] text-sm">Delete Assessment?</h3>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">This cannot be undone.</p>
                  </div>
                </div>

                <div className="p-3 rounded-md bg-[var(--bg-glass)] border border-[var(--border-subtle)] text-xs space-y-1">
                  <div className="font-bold text-[var(--text-primary)] truncate">{target?.unit}</div>
                  <div className="text-[var(--text-muted)] font-mono">
                    {student?.name} · {target?.date} · Score: {target?.score}/{target?.maxScore}
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setDeleteConfirmId(null)}
                    className="flex-1 py-2.5 rounded-md border border-[var(--border-default)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => void handleDeleteAssessment(deleteConfirmId)}
                    className="flex-1 py-2.5 rounded-md bg-red-500 hover:bg-red-400 text-white font-bold text-xs transition-all"
                  >
                    Yes, Delete
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* Attendance Submission Success Modal */}
      <AttendanceSuccessModal
        open={isAttendanceModalOpen}
        onClose={() => setIsAttendanceModalOpen(false)}
        dateStr={new Date().toDateString()}
        totalStudents={attendanceStats.total}
        presentCount={attendanceStats.present}
        lateCount={attendanceStats.late}
        absentCount={attendanceStats.absent}
        excusedCount={attendanceStats.excused}
        sessionName="Morning Practical Lab Session"
        currentLang={currentLang}
      />

      {/* ── Row details (right side) ─────────────────────────────────────────── */}
      {(() => {
        const close = () => setDetail(null);
        const st = detail?.kind === 'student' ? studentsList.find(x => x.id === detail.id) : undefined;
        const as = detail?.kind === 'assessment' ? assessments.find(x => x.id === detail.id) : undefined;
        const asStudent = as ? studentsList.find(x => x.id === as.studentId) : undefined;
        const stAssessments = st ? assessments.filter(a => a.studentId === st.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
        const pctOf = (a: PracticalAssessment) => Math.round((a.score / a.maxScore) * 100);
        const tone = (pct: number) => (pct >= 90 ? 'text-success' : pct >= 75 ? 'text-gold-ink' : 'text-danger');
        return (
          <>
            <DetailPanel
              open={!!st}
              onClose={close}
              label={st ? `Details for ${st.name}` : 'Student'}
              footer={st && (
                <>
                  <button
                    onClick={() => { const id = st.id; close(); setGradingStudentId(id); setGradeTab('detail'); setActiveTab('grades'); }}
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5"
                  >
                    <TrendingUp className="w-4 h-4" /> View Grades
                  </button>
                  <button
                    onClick={() => { const id = st.id; close(); goToAssessments(id); }}
                    className="py-2.5 px-4 rounded-md bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add Assessment
                  </button>
                </>
              )}
            >
              {st && (
                <>
                  <DetailHeader
                    icon={st.name.charAt(0)}
                    eyebrow={st.id}
                    title={st.name}
                    badge={<span className="px-2 py-0.5 rounded-full bg-hover text-[var(--text-primary)] text-[10px] font-bold">{st.competency}</span>}
                    onClose={close}
                  />
                  <DetailBody>
                    <div className="grid grid-cols-2 gap-3">
                      <StatCard size="sm" label="Attendance" value={`${st.attendanceRate}%`} icon={<CalendarCheck />} tone={st.attendanceRate < 75 ? 'danger' : 'success'} valueTone={st.attendanceRate < 75 ? 'danger' : undefined} />
                      <StatCard size="sm" label="Last Grade" value={`${st.lastGrade}%`} icon={<Award />} tone="gold" />
                    </div>
                    <DetailSection title="Details" rows={[
                      ['Course', st.course],
                      ['Shift', st.shift],
                      ['Today', st.todayAttendance],
                    ]} />
                    <DetailSection title={`Assessments (${stAssessments.length})`}>
                      {stAssessments.length === 0 ? (
                        <DetailText>No assessments recorded yet.</DetailText>
                      ) : (
                        <ul className="p-2 rounded-md bg-inset text-xs">
                          {stAssessments.slice(0, 6).map(a => (
                            <li key={a.id}>
                              <button
                                onClick={() => setDetail({ kind: 'assessment', id: a.id })}
                                className="w-full flex items-center justify-between gap-3 p-2 rounded-md hover:bg-hover text-left transition-colors"
                              >
                                <span className="min-w-0">
                                  <span className="block font-semibold text-[var(--text-primary)] truncate">{a.unit}</span>
                                  <span className="block text-[10px] font-mono text-[var(--text-muted)]">{a.date}</span>
                                </span>
                                <span className={`font-mono font-bold ${tone(pctOf(a))}`}>{pctOf(a)}%</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </DetailSection>
                  </DetailBody>
                </>
              )}
            </DetailPanel>

            <DetailPanel
              open={!!as}
              onClose={close}
              label={as ? `${as.unit} assessment` : 'Assessment'}
              footer={as && (
                <>
                  <button
                    onClick={() => { const a = as; close(); handleOpenEditAssessment(a); }}
                    className="flex-1 py-2.5 rounded-md bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5"
                  >
                    <Edit className="w-4 h-4" /> Edit
                  </button>
                  <button
                    onClick={() => { const id = as.id; close(); setDeleteConfirmId(id); }}
                    className="py-2.5 px-4 rounded-md bg-red-500/10 hover:bg-red-500/20 text-danger font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                  >
                    <X className="w-4 h-4" /> Delete
                  </button>
                </>
              )}
            >
              {as && (
                <>
                  <DetailHeader icon={<Award />} eyebrow={asStudent ? `${asStudent.name} · ${asStudent.id}` : as.studentId} title={as.unit} onClose={close} />
                  <DetailBody>
                    <div className="p-4 rounded-md bg-inset space-y-2">
                      <div className="flex items-end justify-between">
                        <div>
                          <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Score</div>
                          <div className={`text-2xl font-mono font-bold mt-1 ${tone(pctOf(as))}`}>
                            {as.score}<span className="text-sm text-[var(--text-muted)]">/{as.maxScore}</span>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          pctOf(as) >= 90 ? 'bg-emerald-500/10 text-success border-emerald-500/30'
                            : pctOf(as) >= 75 ? 'bg-gold/10 text-gold-ink border-gold/30'
                            : 'bg-red-500/10 text-danger border-red-500/30'
                        }`}>
                          {scoreToCompetency(pctOf(as))}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-hover overflow-hidden">
                        <div className={`h-full rounded-full ${pctOf(as) >= 90 ? 'bg-emerald-400' : pctOf(as) >= 75 ? 'bg-gold' : 'bg-red-400'}`} style={{ width: `${pctOf(as)}%` }} />
                      </div>
                    </div>
                    <DetailSection title="Details" rows={[
                      ['Date', as.date],
                      ['Graded by', as.gradedBy],
                      ['Course', asStudent?.course],
                    ]} />
                    <DetailSection title="Notes"><DetailText>{as.notes || 'No notes.'}</DetailText></DetailSection>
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

export default InstructorDashboard;
