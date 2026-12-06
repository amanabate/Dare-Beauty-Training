import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle, Award, BookOpen, CheckCircle, Edit, ExternalLink, Eye, EyeOff, Globe, ImageIcon, Link2, Plus, RefreshCw, Star, Trash2, Upload, X,
} from 'lucide-react';
import {
  ManagedProgram, PROGRAM_CATEGORIES, ProgramApiError, ProgramCategory, ProgramInput, ProgramStatus,
  createProgram, deleteProgram, formatFee, listAdminPrograms, updateProgram, uploadProgramImage,
} from '../../data/programsStore';
import { LayoutToggle, usePersistedLayout } from './LayoutToggle';

const INPUT =
  'w-full p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm outline-none focus:border-gold transition-all placeholder:text-[var(--text-muted)]';
const LABEL = 'block text-[10px] font-bold font-mono uppercase tracking-wider text-[var(--text-secondary)] mb-1';
const DURATIONS = ['3 Months', '6 Months', '3 Months / 6 Months'];

const categoryLabel = (id: ProgramCategory) => PROGRAM_CATEGORIES.find(c => c.id === id)?.label ?? id;
const lines = (text: string) => text.split('\n').map(l => l.trim()).filter(Boolean);

// ── Form ────────────────────────────────────────────────────────────────────────

interface FormState {
  name: string;
  amharicName: string;
  oromoName: string;
  category: ProgramCategory;
  duration: string;
  durationOptions: string;
  fee: string;
  instructor: string;
  image: string;
  description: string;
  amharicDescription: string;
  oromoDescription: string;
  skills: string;
  amharicSkills: string;
  oromoSkills: string;
  trainingUnits: string;
  certification: string;
  popular: boolean;
  status: ProgramStatus;
}

const emptyForm: FormState = {
  name: '', amharicName: '', oromoName: '', category: 'hair', duration: '3 Months', durationOptions: '',
  fee: '', instructor: '', image: '', description: '', amharicDescription: '', oromoDescription: '',
  skills: '', amharicSkills: '', oromoSkills: '', trainingUnits: '', certification: '', popular: false, status: 'Active',
};

const toForm = (p: ManagedProgram): FormState => ({
  name: p.name,
  amharicName: p.amharicName ?? '',
  oromoName: p.oromoName ?? '',
  category: p.category,
  duration: p.duration,
  durationOptions: (p.durationOptions ?? []).join('\n'),
  fee: p.fee == null ? '' : String(p.fee),
  instructor: p.instructor ?? '',
  image: p.image ?? '',
  description: p.description,
  amharicDescription: p.amharicDescription ?? '',
  oromoDescription: p.oromoDescription ?? '',
  skills: (p.skills ?? []).join('\n'),
  amharicSkills: (p.amharicSkills ?? []).join('\n'),
  oromoSkills: (p.oromoSkills ?? []).join('\n'),
  trainingUnits: (p.trainingUnits ?? []).join('\n'),
  certification: p.certification ?? '',
  popular: !!p.popular,
  status: p.status,
});

const toInput = (f: FormState): ProgramInput => ({
  name: f.name.trim(),
  amharicName: f.amharicName.trim(),
  oromoName: f.oromoName.trim() || undefined,
  category: f.category,
  duration: f.duration,
  // The application form offers these as choices; default to the duration itself.
  durationOptions: lines(f.durationOptions).length ? lines(f.durationOptions) : f.duration.split('/').map(s => s.trim()),
  fee: f.fee.trim() === '' ? null : Number(f.fee),
  instructor: f.instructor || null,
  image: f.image.trim(),
  description: f.description.trim(),
  amharicDescription: f.amharicDescription.trim(),
  oromoDescription: f.oromoDescription.trim() || undefined,
  skills: lines(f.skills),
  amharicSkills: lines(f.amharicSkills),
  oromoSkills: lines(f.oromoSkills),
  trainingUnits: lines(f.trainingUnits),
  certification: f.certification.trim(),
  popular: f.popular,
  status: f.status,
});

function ProgramForm({
  program, instructorNames, onClose, onSaved,
}: {
  program: ManagedProgram | null;
  instructorNames: string[];
  onClose: () => void;
  onSaved: (saved: ManagedProgram, created: boolean) => void;
}) {
  const [form, setForm] = useState<FormState>(program ? toForm(program) : emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(f => ({ ...f, [key]: value }));
  const fieldError = (key: string) => fieldErrors[key]?.[0];
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [showLink, setShowLink] = useState(!!program?.image && !program.image.startsWith('/api/program-images/'));

  // Close on Escape, like the other side panels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  /** Uploads the chosen photo straight away; the program saves its URL. */
  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setPhotoError('Choose a JPG, PNG or WebP photo.'); return; }
    if (file.size > 5 * 1024 * 1024) { setPhotoError('The photo must be 5 MB or smaller.'); return; }
    setUploading(true);
    try {
      set('image', await uploadProgramImage(file));
    } catch (err) {
      setPhotoError(err instanceof ProgramApiError ? err.message : 'Could not upload the photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      const input = toInput(form);
      const saved = program ? await updateProgram(program.id, input) : await createProgram(input);
      onSaved(saved, !program);
    } catch (err) {
      if (err instanceof ProgramApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const Err = ({ k }: { k: string }) =>
    fieldError(k) ? <p className="text-[11px] text-danger mt-1">{fieldError(k)}</p> : null;

  return (
    // Same right-side panel as the program details and the other dashboards' panels.
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <motion.form
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        onClick={e => e.stopPropagation()}
        onSubmit={submit}
        role="dialog"
        aria-label={program ? `Edit ${program.name}` : 'Add Program'}
        className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gold/15 text-gold-ink flex items-center justify-center shrink-0">
              {program ? <Edit className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
            </div>
            <div className="min-w-0">
              {program && <span className="font-mono text-[10px] text-gold-ink font-bold">{program.id}</span>}
              <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">{program ? 'Edit Program' : 'Add Program'}</h3>
              <p className="text-xs text-[var(--text-secondary)]">Shown on the website's Programs section and in the application form.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-danger flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
              <span>{error}</span>
            </div>
          )}

          <section className="space-y-3">
            <div>
              <label className={LABEL}>Program name *</label>
              <input className={INPUT} value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Bridal Makeup Masterclass" required maxLength={255} />
              <Err k="name" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL}>Category *</label>
                <select className={INPUT} value={form.category} onChange={e => set('category', e.target.value as ProgramCategory)}>
                  {PROGRAM_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
                <Err k="category" />
              </div>
              <div>
                <label className={LABEL}>Duration *</label>
                <select className={INPUT} value={form.duration} onChange={e => set('duration', e.target.value)}>
                  {(DURATIONS.includes(form.duration) ? DURATIONS : [form.duration, ...DURATIONS]).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                <Err k="duration" />
              </div>
              <div>
                <label className={LABEL}>Fee (ETB)</label>
                <input className={INPUT} type="number" min={0} step={100} inputMode="numeric" value={form.fee} onChange={e => set('fee', e.target.value)} placeholder="e.g. 8500" />
                <Err k="fee" />
              </div>
              <div>
                <label className={LABEL}>Lead instructor</label>
                <select className={INPUT} value={form.instructor} onChange={e => set('instructor', e.target.value)}>
                  <option value="">Not assigned</option>
                  {[...new Set([...(form.instructor ? [form.instructor] : []), ...instructorNames])].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <label className={LABEL}>Description *</label>
              <textarea className={`${INPUT} min-h-24`} value={form.description} onChange={e => set('description', e.target.value)} placeholder="What students learn and who the program is for." required maxLength={5000} />
              <Err k="description" />
            </div>
            <div>
              <span className={LABEL}>Program photo</span>
              <input
                id="program-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }}
              />
              {form.image ? (
                <div className="relative h-56 rounded-2xl overflow-hidden bg-inset border border-[var(--border-default)]">
                  <img src={form.image} alt="Program photo" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  {uploading && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center gap-2 text-white text-xs font-semibold">
                      <RefreshCw className="w-4 h-4 animate-spin" /> Uploading…
                    </div>
                  )}
                  <div className="absolute bottom-3 right-3 flex gap-2">
                    <label htmlFor="program-photo" className="px-3 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all">
                      <Upload className="w-3.5 h-3.5" /> Change photo
                    </label>
                    <button type="button" onClick={() => set('image', '')} className="px-3 py-1.5 rounded-lg bg-black/60 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all">
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="program-photo"
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={e => { e.preventDefault(); setDragOver(false); void pickPhoto(e.dataTransfer.files?.[0]); }}
                  className={`h-56 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors ${
                    dragOver ? 'border-gold bg-gold/10' : photoError ? 'border-red-500/60 bg-red-500/5' : 'border-[var(--border-strong)] bg-inset hover:border-gold/60'
                  }`}
                >
                  {uploading ? (
                    <><RefreshCw className="w-6 h-6 text-gold-ink animate-spin" /><span className="text-xs font-semibold text-[var(--text-primary)]">Uploading…</span></>
                  ) : (
                    <>
                      <span className="w-12 h-12 rounded-2xl bg-gold/15 text-gold-ink flex items-center justify-center"><Upload className="w-6 h-6" /></span>
                      <span className="text-sm font-semibold text-[var(--text-primary)]">Upload photo</span>
                      <span className="text-[11px] text-[var(--text-muted)]">Click or drag a photo here · JPG, PNG or WebP · max 5 MB</span>
                    </>
                  )}
                </label>
              )}
              {photoError && <p className="text-[11px] text-danger mt-1">{photoError}</p>}
              <Err k="image" />

              {showLink ? (
                <div className="mt-2">
                  <label className={LABEL}>Or use an image link</label>
                  <input className={INPUT} type="url" value={form.image.startsWith('/api/') ? '' : form.image} onChange={e => set('image', e.target.value)} placeholder="https://…" />
                </div>
              ) : (
                <button type="button" onClick={() => setShowLink(true)} className="mt-2 text-[11px] text-gold-ink font-semibold inline-flex items-center gap-1 hover:underline">
                  <Link2 className="w-3.5 h-3.5" /> Use an image link instead
                </button>
              )}
            </div>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL}>Training units <span className="normal-case font-sans font-normal">(one per line)</span></label>
              <textarea className={`${INPUT} min-h-28`} value={form.trainingUnits} onChange={e => set('trainingUnits', e.target.value)} placeholder={'Skin Prep & Hygiene\nColour Theory'} />
              <Err k="trainingUnits" />
            </div>
            <div>
              <label className={LABEL}>Skills learned <span className="normal-case font-sans font-normal">(one per line)</span></label>
              <textarea className={`${INPUT} min-h-28`} value={form.skills} onChange={e => set('skills', e.target.value)} placeholder={'Bridal looks\nAirbrush basics'} />
              <Err k="skills" />
            </div>
            <div>
              <label className={LABEL}>Duration choices <span className="normal-case font-sans font-normal">(one per line)</span></label>
              <textarea className={`${INPUT} min-h-20`} value={form.durationOptions} onChange={e => set('durationOptions', e.target.value)} placeholder={'3 Months (Basic)\n6 Months (Advanced)'} />
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Offered in the application form. Leave empty to use the duration.</p>
            </div>
            <div>
              <label className={LABEL}>Certification</label>
              <input className={INPUT} value={form.certification} onChange={e => set('certification', e.target.value)} placeholder="e.g. Certificate in Bridal Makeup" maxLength={255} />
            </div>
          </section>

          <details className="group rounded-2xl border border-[var(--border-default)] bg-[var(--bg-glass)]">
            <summary className="cursor-pointer select-none px-4 py-3 text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-gold-ink" />
              Translations <span className="text-[var(--text-muted)] font-normal">(Amharic and Afaan Oromo, optional)</span>
            </summary>
            <div className="p-4 pt-1 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={LABEL}>Name in Amharic</label>
                  <input className={INPUT} value={form.amharicName} onChange={e => set('amharicName', e.target.value)} maxLength={255} />
                </div>
                <div>
                  <label className={LABEL}>Name in Afaan Oromo</label>
                  <input className={INPUT} value={form.oromoName} onChange={e => set('oromoName', e.target.value)} maxLength={255} />
                </div>
              </div>
              <div>
                <label className={LABEL}>Description in Amharic</label>
                <textarea className={`${INPUT} min-h-20`} value={form.amharicDescription} onChange={e => set('amharicDescription', e.target.value)} />
              </div>
              <div>
                <label className={LABEL}>Description in Afaan Oromo</label>
                <textarea className={`${INPUT} min-h-20`} value={form.oromoDescription} onChange={e => set('oromoDescription', e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={LABEL}>Skills in Amharic</label>
                  <textarea className={`${INPUT} min-h-20`} value={form.amharicSkills} onChange={e => set('amharicSkills', e.target.value)} />
                </div>
                <div>
                  <label className={LABEL}>Skills in Afaan Oromo</label>
                  <textarea className={`${INPUT} min-h-20`} value={form.oromoSkills} onChange={e => set('oromoSkills', e.target.value)} />
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">Visitors who pick a language without a translation see the English text.</p>
            </div>
          </details>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-3 p-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-glass)] cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-[#c49f27]" checked={form.status === 'Active'} onChange={e => set('status', e.target.checked ? 'Active' : 'Hidden')} />
              <span>
                <span className="block text-xs font-semibold text-[var(--text-primary)]">Show on website</span>
                <span className="block text-[11px] text-[var(--text-muted)]">Visitors can see and apply</span>
              </span>
            </label>
            <label className="flex items-center gap-3 p-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-glass)] cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-[#c49f27]" checked={form.popular} onChange={e => set('popular', e.target.checked)} />
              <span>
                <span className="block text-xs font-semibold text-[var(--text-primary)]">Mark as popular</span>
                <span className="block text-[11px] text-[var(--text-muted)]">Adds a "Popular" badge</span>
              </span>
            </label>
          </section>
        </div>

        <div className="flex gap-2 p-5 border-t border-[var(--border-default)]">
          <button
            type="submit"
            disabled={saving || uploading}
            className="flex-1 py-2.5 rounded-xl bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-wait"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
            {saving ? 'Saving…' : program ? 'Save Changes' : 'Add Program'}
          </button>
          <button type="button" onClick={onClose} className="py-2.5 px-4 rounded-xl bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all">
            Cancel
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}

// ── Panel ───────────────────────────────────────────────────────────────────────

export function ProgramsPanel({ instructorNames }: { instructorNames: string[] }) {
  const [programs, setPrograms] = useState<ManagedProgram[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [layout, setLayout] = usePersistedLayout('admin-programs-layout');
  const [editing, setEditing] = useState<ManagedProgram | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ManagedProgram | null>(null);
  // Program whose details are open in the right-side panel (looked up live so edits show at once).
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = viewingId ? programs.find(p => p.id === viewingId) ?? null : null;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setPrograms(await listAdminPrograms());
      setStatus('ready');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load programs.');
      setStatus('error');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const upsert = (saved: ManagedProgram) =>
    setPrograms(prev => {
      const i = prev.findIndex(p => p.id === saved.id);
      const next = i === -1 ? [...prev, saved] : prev.map(p => (p.id === saved.id ? saved : p));
      return next.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    });

  const toggleVisibility = async (p: ManagedProgram) => {
    setBusyId(p.id);
    try {
      const saved = await updateProgram(p.id, { status: p.status === 'Active' ? 'Hidden' : 'Active' });
      upsert(saved);
      setNotice({ tone: 'success', text: saved.status === 'Active' ? `"${saved.name}" is now on the website.` : `"${saved.name}" is hidden from the website.` });
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not update the program.' });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const p = deleting;
    setBusyId(p.id);
    try {
      await deleteProgram(p.id);
      setPrograms(prev => prev.filter(x => x.id !== p.id));
      setNotice({ tone: 'success', text: `"${p.name}" was deleted.` });
      setDeleting(null);
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not delete the program.' });
    } finally {
      setBusyId(null);
    }
  };

  const visibleCount = programs.filter(p => p.status === 'Active').length;

  const StatusBadge = ({ p }: { p: ManagedProgram }) => (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
      p.status === 'Active' ? 'bg-emerald-500/15 text-success' : 'bg-hover text-[var(--text-muted)]'
    }`}>
      {p.status === 'Active' ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
      {p.status === 'Active' ? 'On website' : 'Hidden'}
    </span>
  );

  const Actions = ({ p, full = false }: { p: ManagedProgram; full?: boolean }) => (
    <div className={`flex items-center gap-1.5 ${full ? '' : 'justify-end'}`}>
      <button
        onClick={() => setEditing(p)}
        className={`${full ? 'flex-1 justify-center' : ''} px-2.5 py-1.5 rounded-lg bg-gold/10 hover:bg-gold/20 text-gold-ink text-xs font-bold inline-flex items-center gap-1 border border-gold/20 whitespace-nowrap`}
      >
        <Edit className="w-3 h-3" /> Edit
      </button>
      <button
        onClick={() => toggleVisibility(p)}
        disabled={busyId === p.id}
        title={p.status === 'Active' ? 'Hide from website' : 'Show on website'}
        className={`${full ? 'flex-1 justify-center' : ''} px-2.5 py-1.5 rounded-lg bg-[var(--bg-glass)] hover:bg-hover border border-[var(--border-default)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50`}
      >
        {p.status === 'Active' ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
        {p.status === 'Active' ? 'Hide' : 'Show'}
      </button>
      <button
        onClick={() => setDeleting(p)}
        disabled={busyId === p.id}
        title="Delete program"
        aria-label={`Delete ${p.name}`}
        className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-danger text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-serif text-[var(--text-primary)]">Programs</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Everything here is what visitors see in the website's Programs section and application form.
            {status === 'ready' && ` ${visibleCount} of ${programs.length} shown on the website.`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <LayoutToggle value={layout} onChange={setLayout} />
          <button
            onClick={() => setEditing('new')}
            disabled={status !== 'ready'}
            className="px-4 py-2 rounded-xl bg-gold text-black font-bold text-xs flex items-center gap-1.5 hover:bg-gold-light transition-all shadow disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>Add Program</span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            role="status"
            className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
              notice.tone === 'success' ? 'bg-emerald-500/10 border-emerald-500/25 text-success' : 'bg-red-500/10 border-red-500/25 text-danger'
            }`}
          >
            {notice.tone === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {notice.text}
          </motion.div>
        )}
      </AnimatePresence>

      {status === 'loading' && (
        <div className="p-10 rounded-3xl bg-[var(--bg-panel)] border border-[var(--border-default)] text-center text-xs text-[var(--text-secondary)] flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-gold-ink" /> Loading programs…
        </div>
      )}

      {status === 'error' && (
        <div className="p-6 rounded-3xl bg-[var(--bg-panel)] border border-red-500/30 text-center space-y-3">
          <AlertTriangle className="w-6 h-6 text-danger mx-auto" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">Couldn't load programs</p>
          <p className="text-xs text-[var(--text-secondary)]">{loadError}</p>
          <button onClick={() => void load()} className="px-4 py-2 rounded-xl bg-hover hover:bg-hover-strong text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Try again
          </button>
        </div>
      )}

      {status === 'ready' && programs.length === 0 && (
        <div className="p-12 text-center rounded-3xl border-2 border-dashed border-[var(--border-default)] bg-[var(--bg-glass)] space-y-2">
          <BookOpen className="w-6 h-6 text-gold-ink mx-auto" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">No programs yet</p>
          <p className="text-xs text-[var(--text-secondary)]">Add your first program to show it on the website.</p>
        </div>
      )}

      {status === 'ready' && programs.length > 0 && layout === 'table' && (
        <div className="bg-[var(--bg-panel)] shadow-[var(--shadow-card)] rounded-3xl border border-[var(--border-default)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-inset text-gold-ink font-mono text-[10px] uppercase border-b border-[var(--border-default)]">
                <th className="p-3.5">Program</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Duration</th>
                <th className="p-3.5">Units</th>
                <th className="p-3.5">Lead Instructor</th>
                <th className="p-3.5">Fee</th>
                <th className="p-3.5">Website</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {programs.map(p => (
                <tr
                  key={p.id}
                  onClick={() => setViewingId(p.id)}
                  onKeyDown={e => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setViewingId(p.id);
                    }
                  }}
                  tabIndex={0}
                  title="Click to view program details"
                  aria-label={`${p.name}, view details`}
                  className={`group cursor-pointer hover:bg-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${p.status === 'Hidden' ? 'opacity-70' : ''} ${viewingId === p.id ? 'bg-gold/10' : ''}`}
                >
                  <td className="p-3.5">
                    <div className="flex items-center gap-3 min-w-[14rem]">
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-inset shrink-0 flex items-center justify-center">
                        {p.image ? <img src={p.image} alt="" loading="lazy" className="w-full h-full object-cover" /> : <ImageIcon className="w-4 h-4 text-[var(--text-muted)]" />}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <span className="group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors">{p.name}</span>
                          {p.popular && <Star className="w-3 h-3 text-gold-ink fill-current shrink-0" aria-label="Popular" />}
                        </div>
                        {p.amharicName && <div className="text-[11px] text-[var(--text-muted)] font-serif italic mt-0.5 truncate">{p.amharicName}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 text-[var(--text-secondary)] whitespace-nowrap">{categoryLabel(p.category)}</td>
                  <td className="p-3.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-gold/10 text-gold-ink font-mono text-[10px] font-bold uppercase whitespace-nowrap">{p.duration}</span>
                  </td>
                  <td className="p-3.5 font-mono text-[var(--text-secondary)] whitespace-nowrap">{p.trainingUnits.length}</td>
                  <td className="p-3.5 text-[var(--text-secondary)] whitespace-nowrap">{p.instructor ?? <span className="text-[var(--text-muted)]">Not assigned</span>}</td>
                  <td className={`p-3.5 font-mono font-bold whitespace-nowrap ${p.fee == null ? 'text-[var(--text-muted)] font-normal' : 'text-success'}`}>{formatFee(p.fee)}</td>
                  <td className="p-3.5"><StatusBadge p={p} /></td>
                  <td className="p-3.5 cursor-default" onClick={e => e.stopPropagation()}><Actions p={p} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {status === 'ready' && programs.length > 0 && layout === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {programs.map(p => (
            <div
              key={p.id}
              className={`rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] hover:border-gold/40 transition-all duration-300 overflow-hidden flex flex-col ${p.status === 'Hidden' ? 'opacity-75' : ''}`}
            >
              <div className="relative h-32 bg-inset">
                {p.image ? <img src={p.image} alt="" loading="lazy" className="w-full h-full object-cover" /> : <ImageIcon className="w-6 h-6 text-[var(--text-muted)] absolute inset-0 m-auto" />}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-black/60 text-white font-mono text-[10px] font-bold uppercase backdrop-blur-sm">{p.duration}</span>
                  <StatusBadge p={p} />
                </div>
              </div>
              <div className="p-5 space-y-3 flex-1 flex flex-col">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug">{p.name}</h3>
                    {p.popular && <Star className="w-3.5 h-3.5 text-gold-ink fill-current shrink-0 mt-1" aria-label="Popular" />}
                  </div>
                  {p.amharicName && <p className="text-xs text-[var(--text-secondary)] font-serif italic mt-0.5">{p.amharicName}</p>}
                </div>
                <div className="p-3 rounded-2xl bg-inset text-xs space-y-1 font-mono text-[var(--text-secondary)]">
                  <div><span className="text-[var(--text-muted)]">Category:</span> {categoryLabel(p.category)}</div>
                  <div><span className="text-[var(--text-muted)]">Units:</span> {p.trainingUnits.length} modules</div>
                  <div><span className="text-[var(--text-muted)]">Instructor:</span> {p.instructor ?? 'Not assigned'}</div>
                  <div><span className="text-[var(--text-muted)]">Fee:</span> <span className={p.fee == null ? '' : 'text-success font-bold'}>{formatFee(p.fee)}</span></div>
                </div>
                <div className="mt-auto pt-1"><Actions p={p} full /></div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Program details (right side), opened by clicking a table row */}
      <AnimatePresence>
        {viewing && (
          <motion.div
            key="program-panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
            onClick={() => setViewingId(null)}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
              role="dialog"
              aria-label={`Details for ${viewing.name}`}
              className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
            >
              <div className="relative h-56 bg-inset shrink-0">
                {viewing.image
                  ? <img src={viewing.image} alt="" className="w-full h-full object-cover" />
                  : <ImageIcon className="w-8 h-8 text-[var(--text-muted)] absolute inset-0 m-auto" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <button
                  onClick={() => setViewingId(null)}
                  aria-label="Close"
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/50 text-white hover:bg-black/70 transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="absolute bottom-3 left-5 right-5 surface-dark">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-full bg-black/50 text-white font-mono text-[10px] font-bold uppercase">{viewing.duration}</span>
                    {viewing.popular && (
                      <span className="px-2 py-0.5 rounded-full bg-gold text-black text-[10px] font-bold inline-flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" /> Popular
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold font-serif text-white leading-snug">{viewing.name}</h3>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge p={viewing} />
                  <span className="px-2 py-0.5 rounded-full bg-hover text-[var(--text-secondary)] text-[10px] font-bold">{categoryLabel(viewing.category)}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">{viewing.id}</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-inset">
                    <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Fee</div>
                    <div className={`text-sm font-mono font-bold mt-0.5 ${viewing.fee == null ? 'text-[var(--text-muted)]' : 'text-success'}`}>{formatFee(viewing.fee)}</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-inset">
                    <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Lead instructor</div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5 truncate">{viewing.instructor ?? 'Not assigned'}</div>
                  </div>
                </div>

                <section className="space-y-1.5">
                  <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Description</h4>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{viewing.description}</p>
                </section>

                {viewing.trainingUnits.length > 0 && (
                  <section className="space-y-1.5">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">
                      Training units ({viewing.trainingUnits.length})
                    </h4>
                    <ol className="p-4 rounded-2xl bg-inset text-xs space-y-1.5 list-decimal list-inside text-[var(--text-primary)] marker:text-gold-ink marker:font-mono">
                      {viewing.trainingUnits.map(u => <li key={u}>{u}</li>)}
                    </ol>
                  </section>
                )}

                {viewing.skills.length > 0 && (
                  <section className="space-y-1.5">
                    <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)]">Skills learned</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {viewing.skills.map(sk => (
                        <span key={sk} className="px-2.5 py-1 rounded-full bg-gold/10 text-gold-ink text-[11px] font-semibold border border-gold/20">{sk}</span>
                      ))}
                    </div>
                  </section>
                )}

                {(viewing.durationOptions.length > 0 || viewing.certification) && (
                  <section className="p-4 rounded-2xl bg-inset text-xs space-y-2">
                    {viewing.durationOptions.length > 0 && (
                      <div>
                        <div className="text-[10px] font-mono uppercase text-[var(--text-muted)] mb-1">Duration choices</div>
                        <div className="text-[var(--text-primary)]">{viewing.durationOptions.join(' · ')}</div>
                      </div>
                    )}
                    {viewing.certification && (
                      <div className="flex items-start gap-2 pt-1">
                        <Award className="w-4 h-4 text-gold-ink shrink-0" />
                        <span className="text-[var(--text-primary)]">{viewing.certification}</span>
                      </div>
                    )}
                  </section>
                )}

                <section className="space-y-1.5">
                  <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center gap-1.5">
                    <Globe className="w-3 h-3" /> Translations
                  </h4>
                  <div className="p-4 rounded-2xl bg-inset text-xs space-y-2">
                    <div className="flex justify-between gap-4">
                      <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">Amharic</span>
                      <span className="text-[var(--text-primary)] text-right">{viewing.amharicName || <span className="text-[var(--text-muted)]">Not added</span>}</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5">Afaan Oromo</span>
                      <span className="text-[var(--text-primary)] text-right">{viewing.oromoName || <span className="text-[var(--text-muted)]">Not added</span>}</span>
                    </div>
                  </div>
                </section>

                {viewing.status === 'Active' && (
                  <a
                    href="/#programs"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-gold-ink hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> See it on the website
                  </a>
                )}
              </div>

              <div className="p-5 border-t border-[var(--border-default)] flex gap-2">
                <button
                  onClick={() => { const p = viewing; setViewingId(null); setEditing(p); }}
                  className="flex-1 py-2.5 rounded-xl bg-gold text-black font-bold text-xs hover:bg-gold-light transition-all flex items-center justify-center gap-1.5"
                >
                  <Edit className="w-4 h-4" /> Edit
                </button>
                <button
                  onClick={() => void toggleVisibility(viewing)}
                  disabled={busyId === viewing.id}
                  className="flex-1 py-2.5 rounded-xl bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {viewing.status === 'Active' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  {viewing.status === 'Active' ? 'Hide' : 'Show'}
                </button>
                <button
                  onClick={() => { const p = viewing; setViewingId(null); setDeleting(p); }}
                  aria-label={`Delete ${viewing.name}`}
                  title="Delete program"
                  className="py-2.5 px-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-danger font-bold text-xs transition-all flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editing && (
          <ProgramForm
            key={editing === 'new' ? 'new' : editing.id}
            program={editing === 'new' ? null : editing}
            instructorNames={instructorNames}
            onClose={() => setEditing(null)}
            onSaved={(saved, created) => {
              upsert(saved);
              setEditing(null);
              setNotice({
                tone: 'success',
                text: created
                  ? saved.status === 'Active' ? `"${saved.name}" was added and is now on the website.` : `"${saved.name}" was added (hidden from the website).`
                  : `"${saved.name}" was updated.`,
              });
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setDeleting(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 8 }}
              onClick={e => e.stopPropagation()}
              role="alertdialog"
              aria-labelledby="delete-program-title"
              className="bg-[var(--bg-panel)] border border-red-500/30 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-5"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-500/15 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-danger" />
                </div>
                <div>
                  <h3 id="delete-program-title" className="text-base font-bold text-[var(--text-primary)]">Delete program?</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    <span className="font-bold text-[var(--text-primary)]">{deleting.name}</span> will be removed from the website and the
                    application form. This can't be undone. To take it offline for now, use <span className="font-semibold">Hide</span> instead.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void confirmDelete()}
                  disabled={busyId === deleting.id}
                  className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs transition-all shadow disabled:opacity-60"
                >
                  {busyId === deleting.id ? 'Deleting…' : 'Delete'}
                </button>
                <button onClick={() => setDeleting(null)} className="flex-1 py-2.5 rounded-xl bg-hover hover:bg-hover-strong text-[var(--text-primary)] font-semibold text-xs transition-all">
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
