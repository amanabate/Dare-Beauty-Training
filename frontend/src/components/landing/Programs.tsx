import React, { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Clock, CheckCircle2, ArrowRight, ChevronDown, ChevronUp, BookOpen } from 'lucide-react';
import { usePublicPrograms } from '../../data/programsStore';
import { TrainingProgram, Language } from '../../types';
import { Coverflow } from '../shared/Coverflow';

interface ProgramsProps {
  currentLang: Language;
  onSelectProgram: (program: TrainingProgram) => void;
  onOpenApply: (programId?: string) => void;
}

export const Programs: React.FC<ProgramsProps> = ({
  currentLang,
  onSelectProgram,
  onOpenApply
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  // One expanded card at a time; it collapses when the carousel moves on.
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const collapse = useCallback(() => setExpandedId(null), []);

  // Managed from the admin dashboard's Programs page.
  const programsData = usePublicPrograms();

  const allCategories = [
    { id: 'all', label: currentLang === 'en' ? 'All Programs' : currentLang === 'am' ? 'ሁሉም' : 'Hunda' },
    { id: 'hair', label: currentLang === 'en' ? 'Hair Dressing' : currentLang === 'am' ? 'የሴቶች ፀጉር' : 'Rifeensa Dubartootaa' },
    { id: 'barber', label: currentLang === 'en' ? 'Barbering' : currentLang === 'am' ? 'ባርበሪንግ' : 'Baarbarii' },
    { id: 'makeup', label: currentLang === 'en' ? 'Makeup Art' : currentLang === 'am' ? 'ሜካፕ' : 'Mikaappii' },
    { id: 'nails', label: currentLang === 'en' ? 'Nail Tech' : currentLang === 'am' ? 'ጥፍር አሰራር' : 'Qoollee (Nail)' },
    { id: 'therapy', label: currentLang === 'en' ? 'Beauty Therapy' : currentLang === 'am' ? 'ቆዳ እንክብካቤ' : 'Gogaa Therapy' },
    { id: 'lashes', label: currentLang === 'en' ? 'Eyelashes' : currentLang === 'am' ? 'የዓይን ቆብ' : 'Ija Haguuggii' },
    { id: 'waxing', label: currentLang === 'en' ? 'Hair Waxing' : currentLang === 'am' ? 'ዋክሲንግ' : 'Waaksiingii' },
  ];

  // Only offer filters that have at least one program.
  const categories = allCategories.filter(c => c.id === 'all' || programsData.some(p => p.category === c.id));

  const filteredPrograms = selectedCategory === 'all'
    ? programsData
    : programsData.filter(p => p.category === selectedCategory);

  const toggleExpand = (id: string) => setExpandedId(cur => (cur === id ? null : id));
  const nameOf = (program: TrainingProgram) =>
    currentLang === 'en' ? program.name : currentLang === 'am' ? program.amharicName : (program.oromoName || program.name);

  return (
    <section id="programs" className="py-20 bg-[var(--bg-surface)] relative border-t border-b border-[var(--border-subtle)] transition-colors duration-300 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-10 space-y-3">
          <div className="inline-flex items-center space-x-2 text-xs font-mono font-semibold tracking-widest uppercase text-gold-ink px-3 py-1 bg-gold/15 border border-gold/30 rounded-full">
            <span>{currentLang === 'en' ? 'Vocational Curriculum' : currentLang === 'am' ? 'የሙያ ማሰልጠኛ ፕሮግራሞች' : 'Prograamota Leenjii Ogummaa'}</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--text-primary)] leading-tight">
            {currentLang === 'en' ? 'Professional Training Programs' : currentLang === 'am' ? 'የተዘጋጁ የሙያ ስልጠናዎች' : 'Prograamota Leenjii Ogummaa'}
          </h2>

          <p className="text-[var(--text-secondary)] text-sm sm:text-base font-sans max-w-2xl mx-auto">
            {currentLang === 'en'
              ? 'Select an accredited beauty program. Open any card to see its full course modules and skills.'
              : currentLang === 'am'
              ? 'የስልጠናውን ዝርዝር መረጃ ለማየት ካርዶቹን ይጫኑ።'
              : 'Odeeffannoo guutuu argachuuf kaardii irratti cuqaasaa.'}
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center justify-center flex-wrap gap-2 mb-10">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={selectedCategory === cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 text-xs font-sans uppercase tracking-wider font-semibold rounded-xl transition-all touch-target ${
                selectedCategory === cat.id
                  ? 'bg-gold text-[#0F0F10] shadow-[0_0_18px_rgba(233,195,73,0.3)] font-bold'
                  : 'bg-white/5 text-[var(--text-secondary)] border border-[var(--border-default)] hover:border-gold/40 hover:text-[var(--text-primary)] backdrop-blur'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Programs: 3D coverflow */}
        <Coverflow<TrainingProgram>
          items={filteredPrograms}
          lang={currentLang}
          label={currentLang === 'en' ? 'Training programs' : currentLang === 'am' ? 'የሙያ ስልጠናዎች' : 'Prograamota leenjii'}
          getKey={(p) => p.id}
          getTitle={nameOf}
          resetKey={selectedCategory}
          paused={expandedId !== null}
          onActiveChange={collapse}
          autoplayMs={5500}
          stageClassName="h-[500px] [--cf-step:48%] sm:[--cf-step:62%] lg:[--cf-step:78%]"
          cardClassName="w-[86%] sm:w-[54%] lg:w-[36%] -ml-[43%] sm:-ml-[27%] lg:-ml-[18%]"
          renderCard={(program, { isCenter }) => {
            const isExpanded = isCenter && expandedId === program.id;
            const subName = currentLang === 'om' ? program.name : program.amharicName;
            const description = currentLang === 'en' ? program.description : currentLang === 'am' ? program.amharicDescription : (program.oromoDescription || program.description);
            const skills = currentLang === 'en' ? program.skills : currentLang === 'am' ? program.amharicSkills : (program.oromoSkills || program.skills);
            const detailsId = `program-details-${program.id}`;

            return (
              <div
                className={`h-full bg-[var(--bg-panel)] rounded-2xl flex flex-col overflow-hidden border transition-colors duration-500 ${
                  isCenter ? 'border-gold shadow-xl ring-1 ring-gold/30' : 'border-[var(--border-default)]'
                }`}
              >
                {/* Image header: shrinks away while details are open */}
                <div className={`relative overflow-hidden bg-[var(--bg-panel)] shrink-0 transition-all duration-300 ${isExpanded ? 'h-0' : 'aspect-[16/9]'}`}>
                  <img src={program.image} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  <div className="absolute top-2.5 left-2.5 bg-[#0F0F10]/85 surface-dark backdrop-blur-md text-gold-ink px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-full border border-gold/30 flex items-center space-x-1">
                    <Clock className="w-3 h-3 text-gold-ink" aria-hidden />
                    <span>{program.duration}</span>
                  </div>
                  {program.popular && (
                    <div className="absolute top-2.5 right-2.5 bg-gold text-[#0F0F10] px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase rounded-full shadow">
                      {currentLang === 'en' ? 'Popular' : currentLang === 'am' ? 'ተመራጭ' : 'Filatamaa'}
                    </div>
                  )}
                </div>

                {/* Body: scrolls inside the card when expanded */}
                <div className="p-5 flex-1 min-h-0 overflow-y-auto">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className={`font-serif text-lg font-bold leading-snug transition-colors ${isCenter ? 'text-gold-ink' : 'text-[var(--text-primary)]'}`}>
                        {nameOf(program)}
                      </h3>
                      <p className="text-[11px] font-mono text-gold-ink">{subName}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(program.id)}
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      aria-label={currentLang === 'en' ? (isExpanded ? 'Hide program details' : 'Show program details') : currentLang === 'am' ? 'ዝርዝር መረጃ' : 'Odeeffannoo bal\'aa'}
                      className="touch-target inline-flex items-center justify-center rounded-lg bg-white/5 border border-[var(--border-default)] text-gold-ink hover:bg-gold hover:text-black transition-all shrink-0"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" aria-hidden /> : <ChevronDown className="w-4 h-4" aria-hidden />}
                    </button>
                  </div>

                  <p className={`text-xs text-[var(--text-secondary)] leading-relaxed mt-2.5 font-sans ${isExpanded ? '' : 'line-clamp-3'}`}>
                    {description}
                  </p>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        id={detailsId}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25 }}
                        className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-4 overflow-hidden"
                      >
                        <div>
                          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-primary)] block mb-2 font-bold">
                            {currentLang === 'en' ? 'Core Modules:' : currentLang === 'am' ? 'ዋና ክፍሎች፡' : 'Kutaalee:'}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {program.trainingUnits.map((unit, i) => (
                              <span key={i} className="px-2.5 py-0.5 bg-[var(--bg-glass)] text-[var(--text-primary)] border border-[var(--border-default)] rounded-full text-[10px] font-mono">
                                {unit}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div>
                          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-primary)] block mb-2 font-bold">
                            {currentLang === 'en' ? 'Practical Skills:' : currentLang === 'am' ? 'የሚቀስሙት ክህሎት፡' : 'Ogummaa Shaakalaa:'}
                          </span>
                          <div className="space-y-1.5">
                            {skills.map((skill, idx) => (
                              <div key={idx} className="flex items-center space-x-2 text-xs text-[var(--text-secondary)] font-sans">
                                <CheckCircle2 className="w-3.5 h-3.5 text-gold-ink shrink-0" aria-hidden />
                                <span>{skill}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Footer actions */}
                <div className="px-5 pb-5 pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectProgram(program)}
                    className="flex-1 min-h-[44px] text-[11px] font-sans uppercase tracking-wider font-semibold border border-[var(--border-strong)] text-[var(--text-primary)] rounded-xl hover:border-gold hover:text-gold-ink transition-colors flex items-center justify-center space-x-1"
                  >
                    <BookOpen className="w-3 h-3" aria-hidden />
                    <span>{currentLang === 'en' ? 'Syllabus' : currentLang === 'am' ? 'ካሪኩለም' : 'Silabaasii'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenApply(program.id)}
                    className="flex-1 min-h-[44px] text-[11px] font-sans uppercase tracking-wider font-bold bg-gold text-[#0F0F10] rounded-xl hover:bg-gold-light transition-colors flex items-center justify-center space-x-1 shadow-[0_0_12px_rgba(233,195,73,0.3)]"
                  >
                    <span>{currentLang === 'en' ? 'Apply' : currentLang === 'am' ? 'ማመልከቻ' : 'Itti Aanaati'}</span>
                    <ArrowRight className="w-3 h-3 text-[#0F0F10]" aria-hidden />
                  </button>
                </div>
              </div>
            );
          }}
        />
      </div>
    </section>
  );
};
