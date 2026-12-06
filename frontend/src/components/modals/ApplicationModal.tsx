import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  X, CheckCircle2, User, Mail, Phone, AlertCircle, ArrowRight, ArrowLeft, Award, Lock, Eye, EyeOff,
  Upload, ChevronDown, Check, MapPin, GraduationCap, BookOpen, Info, Loader2,
} from 'lucide-react';
import { Link } from 'react-router';
import { usePublicPrograms } from '../../data/programsStore';
import { instituteInfo } from '../../data/instituteData';
import { Language } from '../../types';
import { PaymentMethodPicker } from './PaymentMethodPicker';
import { findPaymentAccount, usePaymentAccounts } from '../../data/paymentAccounts';
import { AdmissionsApiError, submitApplication } from '../../data/admissionsApi';
import { isEthiopianPhone, sanitizePhoneInput, PHONE_ERROR, PHONE_PLACEHOLDER, PHONE_MAX_LENGTH } from '../../utils/phone';

interface ApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultProgramId?: string;
  currentLang: Language;
  onSubmitApplication?: (application: any) => void;
}

// Enrolling also creates the applicant's account: they sign in with this phone number and
// password once an admin approves the application.
const applicationSchema = z.object({
  fullName:       z.string().min(3, 'Full name must be at least 3 characters'),
  // Optional: many students have no email; it can be added later in Settings.
  email:          z.string().trim().email('Please enter a valid email address').or(z.literal('')),
  phone:          z.string().refine(isEthiopianPhone, PHONE_ERROR),
  password:       z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string(),
  programId:      z.string().min(1, 'Please select a training program'),
  duration:       z.string().min(1, 'Please select program duration'),
  gender:         z.enum(['female', 'male', 'other']),
  educationLevel: z.string().min(1, 'Please select your education level'),
  message:        z.string().optional(),
}).refine(d => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

type FormValues = z.infer<typeof applicationSchema>;

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

// Same field styling as the sign-in and sign-up pages.
const INPUT =
  'w-full bg-[var(--bg-input)] border border-[var(--border-default)] hover:border-[var(--border-strong)] ' +
  'focus:border-gold rounded-xl py-3.5 pl-11 pr-4 text-base sm:text-sm text-[var(--text-primary)] ' +
  'outline-none transition-all placeholder-[var(--text-muted)]';
const SELECT =
  'w-full appearance-none cursor-pointer bg-[var(--bg-input)] border border-[var(--border-default)] ' +
  'hover:border-[var(--border-strong)] focus:border-gold rounded-xl py-3.5 pl-11 pr-10 text-base sm:text-sm ' +
  'text-[var(--text-primary)] outline-none transition-all';
const LABEL = 'block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5';
const ICON = 'w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none';
const PRIMARY =
  'flex items-center justify-center gap-2.5 py-4 px-4 sm:px-6 rounded-xl bg-gold hover:brightness-110 active:scale-[.99] ' +
  'text-black font-bold text-[13px] sm:text-sm uppercase tracking-wider sm:tracking-widest whitespace-nowrap shadow-xl shadow-gold/20 transition-all';
const SECONDARY =
  'flex items-center justify-center gap-2 py-4 px-4 sm:px-5 rounded-xl border border-[var(--border-default)] ' +
  'hover:border-gold/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm font-semibold transition-all';

const choiceClass = (active: boolean) =>
  `flex items-center gap-3 px-4 py-3.5 rounded-xl border cursor-pointer select-none transition-all ${
    active
      ? 'border-gold bg-gold/10'
      : 'border-[var(--border-default)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]'
  }`;

const RadioDot = ({ active }: { active: boolean }) => (
  <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${active ? 'border-gold' : 'border-[var(--border-strong)]'}`}>
    {active && <span className="w-2 h-2 rounded-full bg-gold" />}
  </span>
);

const FieldError = ({ message }: { message?: string }) =>
  message ? (
    <p className="mt-1.5 text-[11px] text-danger flex items-center gap-1">
      <AlertCircle className="w-3 h-3 shrink-0" />{message}
    </p>
  ) : null;

export const ApplicationModal: React.FC<ApplicationModalProps> = ({
  isOpen,
  onClose,
  defaultProgramId,
  currentLang,
  onSubmitApplication,
}) => {
  const [step, setStep]               = useState<1 | 2>(1);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [refId, setRefId]             = useState<string>('');
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>('');
  const [showPw, setShowPw] = useState(false);
  const paymentAccounts = usePaymentAccounts();

  const {
    register,
    handleSubmit,
    watch,
    trigger,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(applicationSchema),
    defaultValues: {
      fullName:       '',
      email:          '',
      phone:          '',
      password:       '',
      confirmPassword: '',
      programId:      defaultProgramId || 'hair-dressing',
      duration:       '3 Months',
      gender:         'female',
      educationLevel: 'Grade 10 Complete',
      message:        '',
    },
  });

  // Live list from the admin's Programs page (hidden programs are not offered).
  const programs          = usePublicPrograms();
  const selectedProgramId = watch('programId');
  const selectedProgram   = programs.find(p => p.id === selectedProgramId) ?? programs[0];
  const durationOptions   = selectedProgram?.durationOptions ?? [];
  const duration          = watch('duration');

  // Keep the chosen duration valid for the chosen program.
  useEffect(() => {
    if (durationOptions.length && !durationOptions.includes(duration)) {
      setValue('duration', durationOptions[0]);
    }
  }, [selectedProgramId, durationOptions, duration, setValue]);

  // Close on Escape.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const t = {
    badge:     currentLang === 'am' ? 'የኦንላይን ምዝገባ' : currentLang === 'om' ? 'Galmee Sararaa' : 'Online Admission',
    title:     currentLang === 'am' ? 'የስልጠና ማመልከቻ' : currentLang === 'om' ? 'Unka Iyyannoo Leenjii' : 'Enrollment Application',
    sub:       currentLang === 'am' ? 'ማመልከቻዎን በሁለት ቀላል ደረጃዎች ያጠናቅቁ።' : currentLang === 'om' ? 'Iyyannoo kee tarkaanfii lamaan xumuri.' : 'Complete your application in two short steps.',
    step1:     currentLang === 'am' ? 'የግል መረጃ' : currentLang === 'om' ? 'Odeeffannoo Dhuunfaa' : 'Personal Details',
    step1Hint: currentLang === 'am' ? 'ስም፣ ስልክ፣ የይለፍ ቃል' : 'Name, phone and your account password',
    step2:     currentLang === 'am' ? 'ኮርስ እና ክፍያ' : currentLang === 'om' ? 'Koorsii fi Kaffaltii' : 'Program & Payment',
    step2Hint: currentLang === 'am' ? 'ኮርስ፣ ጊዜ፣ ደረሰኝ' : 'Program, duration and receipt',
    stepOf:    (n: number) => currentLang === 'am' ? `ደረጃ ${n} ከ 2` : `Step ${n} of 2`,
    name:      currentLang === 'am' ? 'ሙሉ ስም' : 'Full Name',
    phone:     currentLang === 'am' ? 'ስልክ ቁጥር' : 'Phone Number',
    email:     currentLang === 'am' ? 'ኢሜይል' : 'Email Address',
    optional:  currentLang === 'am' ? '(አማራጭ)' : currentLang === 'om' ? '(Filannoo)' : '(optional)',
    gender:    currentLang === 'am' ? 'ፆታ' : 'Gender',
    password:  currentLang === 'am' ? 'የይለፍ ቃል' : currentLang === 'om' ? 'Jecha Darbiinsaa' : 'Create Password',
    confirmPw: currentLang === 'am' ? 'የይለፍ ቃል ያረጋግጡ' : currentLang === 'om' ? 'Mirkaneessaa' : 'Confirm Password',
    accountHint: currentLang === 'am'
      ? 'ይህ ምዝገባ አካውንትዎንም ይፈጥራል። ከጸደቀ በኋላ በስልክ ቁጥርዎ እና በዚህ የይለፍ ቃል ይገባሉ።'
      : currentLang === 'om'
      ? "Galmeen kun akkaawuntii kees ni uuma. Erga mirkanaa'ee booda lakkoofsa bilbilaa fi jecha darbii kanaan seentu."
      : 'This also creates your student account. Once approved, sign in with your phone number and this password.',
    female:    currentLang === 'am' ? 'ሴት' : 'Female',
    male:      currentLang === 'am' ? 'ወንድ' : 'Male',
    next:      currentLang === 'am' ? 'ቀጣይ' : 'Continue',
    back:      currentLang === 'am' ? 'ተመለስ' : 'Back',
    program:   currentLang === 'am' ? 'የስልጠና ዘርፍ' : 'Training Program',
    duration:  currentLang === 'am' ? 'የስልጠና ጊዜ' : 'Duration',
    education: currentLang === 'am' ? 'የትምህርት ደረጃ' : 'Educational Qualification',
    payTo:     currentLang === 'am' ? 'የክፍያ ዘዴ' : currentLang === 'om' ? 'Mala Kaffaltii' : 'Pay Registration Fee To',
    receipt:   currentLang === 'en' ? 'Registration Payment Receipt' : currentLang === 'am' ? 'የምዝገባ ክፍያ ደረሰኝ' : 'Raagaa Kaffaltii Galmee',
    upload:    currentLang === 'en' ? 'Upload payment screenshot' : currentLang === 'am' ? 'የክፍያ ደረሰኝ ስክሪንሾት ይጫኑ' : "Suuraa Raagaa Ol'kaa'i",
    uploadHint: 'JPG, PNG or HEIC · max 5 MB',
    uploaded:  currentLang === 'en' ? 'Receipt uploaded' : currentLang === 'am' ? 'ደረሰኝ ተጭኗል' : "Raagaan Ol'kaa'e",
    remove:    currentLang === 'en' ? 'Remove' : currentLang === 'am' ? 'አስወግድ' : 'Balleessi',
    receiptNeeded: currentLang === 'en' ? 'Please upload your registration payment receipt.'
      : currentLang === 'am' ? 'እባክዎ የምዝገባ ክፍያ ደረሰኝዎን ይጫኑ።'
      : "Maaloo raagaa kaffaltii galmee keessanii ol'kaa'aa.",
    receiptTooBig: 'The image is larger than 5 MB. Please choose a smaller screenshot.',
    receiptInfo: currentLang === 'en'
      ? 'Upload a clear screenshot of your registration fee payment (bank transfer, mobile money or Telebirr confirmation).'
      : currentLang === 'am'
      ? 'እባክዎ የምዝገባ ክፍያዎን ያረጋገጠ (ባንክ ዝውውር፣ ሞባይል ገንዘብ ወይም ቴሌብር) ግልጽ ስክሪንሾት ይጫኑ።'
      : "Maaloo suuraa raagaa kaffaltii galmee keessanii (dabarsaa baankii, maallaqa mobaayilaa ykn Telebirr) ifa ta'e ol'kaa'aa.",
    submit:    currentLang === 'am' ? 'ማመልከቻ ላክ' : 'Submit Application',
    panelTitle: currentLang === 'am' ? 'የውበት ሙያ ጉዞዎን ይጀምሩ' : 'Start your beauty career.',
    panelText: currentLang === 'am'
      ? 'በተግባር ላይ ያተኮረ ስልጠና፣ እውቅና ያለው ሰርተፊኬት እና የስራ ትስስር።'
      : 'Hands-on training, an accredited certificate and job placement support.',
  };

  const goNext = async () => {
    const ok = await trigger(['fullName', 'phone', 'email', 'gender', 'password', 'confirmPassword']);
    if (ok) setStep(2);
  };

  const pickReceipt = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceiptError(t.receiptTooBig);
      return;
    }
    setReceiptError(null);
    setPaymentScreenshot(file);
    const reader = new FileReader();
    reader.onloadend = () => setScreenshotPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const onSubmit = async (data: FormValues) => {
    if (!paymentScreenshot) {
      setReceiptError(t.receiptNeeded);
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    const paidTo = findPaymentAccount(paymentAccounts, paymentMethod)?.name ?? '';
    try {
      // Goes to the server so the admin sees it, whatever device the applicant uses.
      const saved = await submitApplication({
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        email: data.email.trim(),
        password: data.password,
        programId: data.programId,
        duration: data.duration,
        gender: data.gender,
        educationLevel: data.educationLevel,
        message: data.message,
        paymentMethod: paidTo,
        paymentReceipt: paymentScreenshot,
      });
      setRefId(saved.id);
      onSubmitApplication?.({
        id: saved.id,
        name: saved.fullName,
        program: saved.program,
        duration: saved.duration,
        paymentMethod: paidTo,
      });
      setIsSubmitted(true);
    } catch (e) {
      setSubmitError(e instanceof AdmissionsApiError ? e.message : 'Could not send your application. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const steps = [
    { n: 1, title: t.step1, hint: t.step1Hint },
    { n: 2, title: t.step2, hint: t.step2Hint },
  ];

  return (
    <div
      className="app-modal fixed inset-0 z-[80] bg-overlay backdrop-blur-sm overflow-y-auto lg:overflow-hidden lg:bg-[var(--bg-base)]"
      onClick={onClose}
    >
      <div className="min-h-full lg:h-full flex items-stretch sm:items-center justify-center sm:p-6 lg:p-0">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={t.title}
          onClick={e => e.stopPropagation()}
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full sm:max-w-4xl lg:max-w-none lg:h-full flex bg-[var(--bg-surface)] sm:rounded-3xl lg:rounded-none overflow-hidden sm:border sm:border-[var(--border-default)] lg:border-0 shadow-2xl lg:shadow-none"
        >
          {/* ── Photo panel (tablet and desktop) ─────────────────────────── */}
          <aside className="surface-dark hidden md:flex md:w-[38%] lg:w-[52%] relative shrink-0">
            <img
              src="/images/dare_about_training_1785909267732.jpg"
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/55 to-black/85 lg:bg-gradient-to-r lg:from-black/10 lg:via-black/40 lg:to-black/80" />
            <div className="hidden lg:block absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />

            <div className="relative z-10 flex flex-col justify-between p-8 lg:p-14 w-full">
              <div className="flex items-center gap-3">
                <img src="/images/dareLogo.jpeg" alt="" className="w-10 h-10 lg:w-12 lg:h-12 rounded-full object-cover border-2 border-gold/60 shadow-lg shrink-0" />
                <div>
                  <span className="block font-serif text-lg lg:text-2xl font-bold text-white drop-shadow-lg leading-none">{instituteInfo.nameShort}</span>
                  <span className="block text-[10px] lg:text-[11px] tracking-[0.25em] text-gold-ink uppercase font-mono mt-1">Admissions</span>
                </div>
              </div>

              <div className="space-y-6 lg:space-y-8">
                <div>
                  <p className="text-2xl lg:text-[2.25rem] font-serif font-bold text-white leading-snug lg:leading-tight drop-shadow-md lg:max-w-sm">{t.panelTitle}</p>
                  <p className="text-xs lg:text-sm text-gray-300 leading-relaxed mt-2 lg:mt-4 lg:max-w-xs">{t.panelText}</p>
                </div>

                {/* Steps */}
                <ol className="space-y-3 lg:space-y-4">
                  {steps.map(s => {
                    const done = isSubmitted || step > s.n;
                    const current = !isSubmitted && step === s.n;
                    return (
                      <li key={s.n} className="flex items-center gap-3">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border transition-colors shrink-0 ${
                          done ? 'bg-gold border-gold text-black'
                            : current ? 'border-gold text-gold-ink bg-gold/10'
                            : 'border-white/25 text-gray-400'
                        }`}>
                          {done ? <Check className="w-4 h-4" /> : s.n}
                        </span>
                        <div className="min-w-0">
                          <div className={`text-sm font-semibold ${current || done ? 'text-white' : 'text-gray-400'}`}>{s.title}</div>
                          <div className="text-[11px] text-gray-400">{s.hint}</div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="pt-5 border-t border-white/15 space-y-1.5 text-[11px] lg:text-xs text-gray-300">
                <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-gold-ink shrink-0" />{instituteInfo.phonePrimary}</p>
                <p className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-gold-ink shrink-0" />Tsara Tsion, Burayu, Sheger City</p>
              </div>
            </div>
          </aside>

          {/* ── Form side ─────────────────────────────────────────────────── */}
          <div className="flex-1 min-w-0 px-5 pt-6 pb-8 sm:px-8 sm:pt-8 md:px-10 md:py-10 lg:p-0 lg:h-full lg:overflow-y-auto relative">
            {/* Desktop: same "Back to Home" link as the sign-in page */}
            <button
              type="button"
              onClick={onClose}
              className="hidden lg:flex absolute top-8 left-8 z-20 items-center space-x-1.5 text-xs text-[var(--text-muted)] hover:text-gold-ink transition-colors group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Back to Home</span>
            </button>

            <div className="lg:min-h-full lg:flex lg:items-center lg:justify-center lg:px-10 lg:pt-20 lg:pb-12">
            <div className="w-full lg:max-w-[460px]">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="lg:hidden absolute top-4 right-4 sm:top-5 sm:right-5 w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>

            {!isSubmitted ? (
              <>
                {/* Brand mark (phones and desktop, like the sign-in page; hidden on tablets where the photo panel shows it) */}
                <div className="flex items-center space-x-2.5 mb-5 lg:mb-8 md:hidden lg:flex">
                  <img src="/images/dareLogo.jpeg" alt="" className="w-9 h-9 rounded-full object-cover border border-gold/50 shadow-lg shrink-0" />
                  <span className="text-[10px] font-mono tracking-[0.2em] text-gold-ink uppercase font-bold">{t.badge}</span>
                </div>

                <h2 className="text-[1.75rem] sm:text-[2rem] font-serif font-bold text-[var(--text-primary)] leading-tight pr-10">
                  {t.title}
                </h2>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{t.sub}</p>

                {/* Progress */}
                <div className="mt-6 mb-6">
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-widest mb-2">
                    <span className="text-gold-ink font-bold">{t.stepOf(step)}</span>
                    <span className="text-[var(--text-muted)]">{step === 1 ? t.step1 : t.step2}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[1, 2].map(n => (
                      <span key={n} className={`h-1 rounded-full transition-colors duration-300 ${step >= n ? 'bg-gold' : 'bg-[var(--border-default)]'}`} />
                    ))}
                  </div>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} noValidate>
                  <AnimatePresence mode="wait">
                    {step === 1 && (
                      <motion.div
                        key="step1"
                        initial={{ opacity: 0, x: -14 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -14 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-4 sm:space-y-5"
                      >
                        <div>
                          <label htmlFor="app-name" className={LABEL}>{t.name} *</label>
                          <div className="relative">
                            <User className={ICON} />
                            <input id="app-name" type="text" autoComplete="name" {...register('fullName')} placeholder="e.g. Abebech Tadesse" className={INPUT} />
                          </div>
                          <FieldError message={errors.fullName?.message} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="app-phone" className={LABEL}>{t.phone} *</label>
                            <div className="relative">
                              <Phone className={ICON} />
                              <input id="app-phone" type="tel" inputMode="tel" autoComplete="tel" {...register('phone', { onChange: e => { e.target.value = sanitizePhoneInput(e.target.value); } })} maxLength={PHONE_MAX_LENGTH} placeholder={PHONE_PLACEHOLDER} className={INPUT} />
                            </div>
                            <FieldError message={errors.phone?.message} />
                          </div>
                          <div>
                            <label htmlFor="app-email" className={LABEL}>{t.email} <span className="normal-case tracking-normal font-medium text-[var(--text-muted)]">{t.optional}</span></label>
                            <div className="relative">
                              <Mail className={ICON} />
                              <input id="app-email" type="email" autoComplete="email" {...register('email')} placeholder="you@mail.com" className={INPUT} />
                            </div>
                            <FieldError message={errors.email?.message} />
                          </div>
                        </div>

                        <div>
                          <span className={LABEL}>{t.gender} *</span>
                          <div className="grid grid-cols-2 gap-3">
                            {(['female', 'male'] as const).map(g => {
                              const active = watch('gender') === g;
                              return (
                                <label key={g} className={choiceClass(active)}>
                                  <input type="radio" value={g} {...register('gender')} className="sr-only" />
                                  <RadioDot active={active} />
                                  <span className="text-sm font-semibold text-[var(--text-primary)]">{g === 'female' ? t.female : t.male}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="app-password" className={LABEL}>{t.password} *</label>
                            <div className="relative">
                              <Lock className={ICON} />
                              <input id="app-password" type={showPw ? 'text' : 'password'} autoComplete="new-password" {...register('password')} placeholder="••••••••" className={`${INPUT} pr-11`} />
                              <button type="button" onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
                                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>
                            <FieldError message={errors.password?.message} />
                          </div>
                          <div>
                            <label htmlFor="app-password-confirm" className={LABEL}>{t.confirmPw} *</label>
                            <div className="relative">
                              <Lock className={ICON} />
                              <input id="app-password-confirm" type={showPw ? 'text' : 'password'} autoComplete="new-password" {...register('confirmPassword')} placeholder="••••••••" className={INPUT} />
                            </div>
                            <FieldError message={errors.confirmPassword?.message} />
                          </div>
                        </div>
                        <p className="-mt-1 flex items-start gap-2 text-[11px] text-[var(--text-muted)] leading-relaxed">
                          <Info className="w-3.5 h-3.5 shrink-0 mt-px text-gold-ink" />
                          {t.accountHint}
                        </p>

                        <button type="button" onClick={goNext} className={`${PRIMARY} w-full mt-2`}>
                          {t.next}
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </motion.div>
                    )}

                    {step === 2 && (
                      <motion.div
                        key="step2"
                        initial={{ opacity: 0, x: 14 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 14 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-4 sm:space-y-5"
                      >
                        <div>
                          <label htmlFor="app-program" className={LABEL}>{t.program} *</label>
                          <div className="relative">
                            <BookOpen className={ICON} />
                            <select id="app-program" {...register('programId')} className={SELECT}>
                              {programs.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                            <ChevronDown className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                          </div>
                        </div>

                        {durationOptions.length > 0 && (
                          <div>
                            <span className={LABEL}>{t.duration} *</span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {durationOptions.map(dur => {
                                const active = duration === dur;
                                return (
                                  <label key={dur} className={choiceClass(active)}>
                                    <input type="radio" value={dur} {...register('duration')} className="sr-only" />
                                    <RadioDot active={active} />
                                    <span className="text-sm font-semibold text-[var(--text-primary)]">{dur}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div>
                          <label htmlFor="app-education" className={LABEL}>{t.education}</label>
                          <div className="relative">
                            <GraduationCap className={ICON} />
                            <select id="app-education" {...register('educationLevel')} className={SELECT}>
                              <option value="Grade 8 Complete">Grade 8 Complete</option>
                              <option value="Grade 10 Complete">Grade 10 Complete</option>
                              <option value="Grade 12 Complete">Grade 12 Complete</option>
                              <option value="College/University Degree">College / University Degree</option>
                            </select>
                            <ChevronDown className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                          </div>
                        </div>

                        {/* Where to pay */}
                        <PaymentMethodPicker accounts={paymentAccounts} value={paymentMethod} onChange={setPaymentMethod} label={t.payTo} />

                        {/* Payment receipt */}
                        <div>
                          <span className={LABEL}>{t.receipt} <span className="text-danger">*</span></span>
                          {screenshotPreview ? (
                            <div className="flex items-center gap-3 p-3 rounded-xl border border-gold/50 bg-gold/10">
                              <img src={screenshotPreview} alt="Payment receipt" className="w-14 h-14 rounded-lg object-cover border border-[var(--border-default)] shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />{t.uploaded}
                                </div>
                                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">{paymentScreenshot?.name}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => { setPaymentScreenshot(null); setScreenshotPreview(null); }}
                                className="text-xs font-semibold text-danger px-3 py-2 rounded-lg hover:bg-red-500/10 transition-colors shrink-0"
                              >
                                {t.remove}
                              </button>
                            </div>
                          ) : (
                            <label
                              htmlFor="payment-screenshot"
                              className={`flex items-center gap-4 p-4 rounded-xl border border-dashed cursor-pointer transition-colors ${
                                receiptError ? 'border-red-500/60 bg-red-500/5' : 'border-[var(--border-strong)] bg-[var(--bg-input)] hover:border-gold/60'
                              }`}
                            >
                              <span className="w-11 h-11 rounded-xl bg-gold/15 text-gold-ink flex items-center justify-center shrink-0">
                                <Upload className="w-5 h-5" />
                              </span>
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-[var(--text-primary)]">{t.upload}</span>
                                <span className="block text-xs text-[var(--text-muted)] mt-0.5">{t.uploadHint}</span>
                              </span>
                            </label>
                          )}
                          <input
                            id="payment-screenshot"
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={e => { pickReceipt(e.target.files?.[0]); e.target.value = ''; }}
                          />
                          <FieldError message={receiptError ?? undefined} />
                          <p className="mt-2 flex items-start gap-2 text-[11px] text-[var(--text-muted)] leading-relaxed">
                            <Info className="w-3.5 h-3.5 shrink-0 mt-px text-gold-ink" />
                            {t.receiptInfo}
                          </p>
                        </div>

                        <div className="flex gap-3 pt-2">
                          <button type="button" onClick={() => setStep(1)} className={SECONDARY}>
                            <ArrowLeft className="w-4 h-4" />
                            {t.back}
                          </button>
                          <button type="submit" disabled={submitting} className={`${PRIMARY} flex-1 disabled:opacity-60 disabled:cursor-wait`}>
                            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                            {submitting ? (currentLang === 'am' ? 'በመላክ ላይ…' : 'Sending…') : t.submit}
                            {!submitting && <ArrowRight className="w-4 h-4" />}
                          </button>
                        </div>
                        {submitError && (
                          <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-danger">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-px" />{submitError}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </form>
              </>
            ) : (
              /* ── Success ── */
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="min-h-[60vh] md:min-h-[28rem] flex flex-col items-center justify-center text-center gap-5 py-6"
              >
                <div className="w-16 h-16 rounded-full bg-gold flex items-center justify-center shadow-xl shadow-gold/20">
                  <CheckCircle2 className="w-8 h-8 text-black" />
                </div>

                <div>
                  <h3 className="text-[1.75rem] font-serif font-bold text-[var(--text-primary)] leading-tight">
                    {currentLang === 'en' ? 'Application submitted' : 'ማመልከቻዎ ተልኳል'}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed mt-2">
                    {currentLang === 'en'
                      ? 'Thank you for choosing Dare. Our admissions team will check your receipt and contact you within 24 hours.'
                      : 'ደሬን ስለመረጡ እናመሰግናለን። ቡድናችን በ 24 ሰዓት ውስጥ ያናግርዎታል።'}
                  </p>
                </div>

                <div className="w-full max-w-xs rounded-2xl bg-[var(--bg-input)] border border-[var(--border-default)] p-5">
                  <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-gold-ink">
                    <Award className="w-3.5 h-3.5" />
                    {currentLang === 'en' ? 'Reference number' : 'የምዝገባ ቁጥር'}
                  </div>
                  <div className="font-mono text-2xl font-bold text-[var(--text-primary)] tracking-wider mt-2">{refId}</div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">Keep this number for your records.</p>
                </div>

                {/* Next step: the account was created with the application; it opens once approved */}
                <p className="w-full max-w-xs text-xs text-[var(--text-secondary)] leading-relaxed p-3 rounded-xl border border-gold/30 bg-gold/5">
                  {currentLang === 'am'
                    ? 'አካውንትዎ ተፈጥሯል። ማመልከቻዎ ከጸደቀ በኋላ በስልክ ቁጥርዎ እና በይለፍ ቃልዎ '
                    : 'Your account is created and your application is under review while the admin checks your payment. Once it is approved, '}
                  <Link to="/auth/signin" onClick={onClose} className="font-bold text-gold-ink underline underline-offset-2">
                    {currentLang === 'am' ? 'ይግቡ' : 'sign in'}
                  </Link>
                  {currentLang === 'am' ? '።' : ' with your phone number and password to open the student portal.'}
                </p>

                <div className="text-xs text-[var(--text-muted)] space-y-1">
                  <p className="flex items-center justify-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-gold-ink" />Tsara Tsion, Burayu, Sheger City</p>
                  <p className="flex items-center justify-center gap-1.5"><Phone className="w-3.5 h-3.5 text-gold-ink" />{instituteInfo.phonePrimary}</p>
                </div>

                <button type="button" onClick={onClose} className={`${PRIMARY} w-full max-w-xs`}>
                  {currentLang === 'en' ? 'Done' : 'ዝጋ'}
                </button>
              </motion.div>
            )}
            </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
