import React from 'react';
import { processSteps } from '../../data/instituteData';
import { Language, AdmissionStep } from '../../types';
import { Coverflow } from '../shared/Coverflow';

interface ProcessTimelineProps {
  currentLang: Language;
  onOpenApply: () => void;
}

export const ProcessTimeline: React.FC<ProcessTimelineProps> = ({ currentLang, onOpenApply }) => {
  const titleOf = (step: AdmissionStep) =>
    currentLang === 'en' ? step.title : currentLang === 'am' ? step.amharicTitle : (step.oromoTitle || step.title);
  const stepWord = currentLang === 'en' ? 'Step' : currentLang === 'am' ? 'ደረጃ' : 'Sadarkaa';

  return (
    <section className="py-24 bg-[#FFF8F0]/80 dark:bg-[#0B0B0B] relative overflow-hidden border-t border-b border-line transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center space-x-2 text-xs font-semibold tracking-widest uppercase text-gold-ink mb-2">
            <span>{currentLang === 'en' ? 'Student Journey' : currentLang === 'am' ? 'የተማሪዎች ጉዞ' : 'Imala Barattootaa'}</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-ink leading-tight mb-4">
            {currentLang === 'en' ? '5-Step Training Process' : currentLang === 'am' ? 'የ 5-ደረጃ ስልጠና ሂደት' : 'Adeemsa Leenjii Sadarkaa 5'}
          </h2>

          <p className="text-body text-base">
            {currentLang === 'en'
              ? 'A structured pathway designed to transform beginner enthusiasm into certified professional mastery.'
              : currentLang === 'am'
              ? 'ከምዝገባ ጀምሮ በስኬት ተመርቀው ስራ እስከመያዝ ያለው ቀላል እና ግልፅ አካሄድ።'
              : 'Jalqaba irraa kaasee hanga eebbaatti adeemsa salphaa fi ifa ta\'e.'}
          </p>
        </div>

        {/* 3D coverflow: one step in front, its neighbours turned away on either side */}
        <Coverflow
          items={processSteps}
          lang={currentLang}
          label={currentLang === 'en' ? 'Training process steps' : currentLang === 'am' ? 'የስልጠና ሂደት ደረጃዎች' : 'Sadarkaalee adeemsa leenjii'}
          getKey={(step) => String(step.step)}
          getTitle={titleOf}
          stageClassName="h-[350px] min-[400px]:h-[320px] sm:h-[330px] lg:h-[310px] [--cf-step:48%] sm:[--cf-step:62%] lg:[--cf-step:78%]"
          cardClassName="w-[84%] sm:w-[52%] lg:w-[36%] -ml-[42%] sm:-ml-[26%] lg:-ml-[18%]"
          renderCard={(step, { isCenter }) => (
            <div
              className={`h-full bg-tile border p-6 sm:p-8 flex flex-col relative overflow-hidden transition-all duration-500 ${
                isCenter ? 'border-gold shadow-xl' : 'border-gold/30'
              }`}
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-line">
                <span className="font-serif text-3xl font-bold text-gold-ink">0{step.step}</span>
                <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-secondary)]">
                  {stepWord} {step.step} / {processSteps.length}
                </span>
              </div>

              <h3 className="font-serif text-lg sm:text-xl font-bold text-ink mb-2">{titleOf(step)}</h3>
              <p className="text-sm text-body leading-relaxed">
                {currentLang === 'en' ? step.desc : currentLang === 'am' ? step.amharicDesc : (step.oromoDesc || step.desc)}
              </p>

              {/* Where this step sits in the journey */}
              <div className="mt-auto pt-4 flex gap-1.5" aria-hidden>
                {processSteps.map(s => (
                  <span key={s.step} className={`h-1 flex-1 rounded-full ${s.step <= step.step ? 'bg-gold' : 'bg-[var(--text-muted)]/30'}`} />
                ))}
              </div>

              {step.step === processSteps.length && (
                <button
                  type="button"
                  onClick={onOpenApply}
                  className="mt-4 w-full py-2.5 bg-[#111111] surface-dark dark:bg-gold text-white dark:text-black text-[11px] uppercase tracking-wider font-semibold hover:bg-gold dark:hover:bg-white hover:text-black transition-colors"
                >
                  {currentLang === 'en' ? 'Start Step 1' : currentLang === 'am' ? 'ደረጃ 1ን ይጀምሩ' : 'Sadarkaa 1 Jalqabaa'}
                </button>
              )}
            </div>
          )}
        />
      </div>
    </section>
  );
};
