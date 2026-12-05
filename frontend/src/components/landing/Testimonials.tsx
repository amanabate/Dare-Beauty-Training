import React from 'react';
import { Star, Quote } from 'lucide-react';
import { testimonialsData } from '../../data/instituteData';
import { Language } from '../../types';
import { Coverflow } from '../shared/Coverflow';

interface TestimonialsProps {
  currentLang: Language;
}

type Story = (typeof testimonialsData)[number];

export const Testimonials: React.FC<TestimonialsProps> = ({ currentLang }) => {
  const quoteOf = (s: Story) =>
    currentLang === 'en' ? s.quote : currentLang === 'am' ? s.amharicQuote : (s.oromoQuote || s.quote);

  const title =
    currentLang === 'en' ? 'Student Success Stories' :
    currentLang === 'am' ? 'የተመረቁ ተማሪዎች የስኬት ታሪክ' :
    'Seenaa Milkaa\'ina Barattootaa';

  const subtitle =
    currentLang === 'en'
      ? 'Hear how training at Dare Institute transformed our students into successful salon owners, celebrity stylists, and beauty specialists.'
      : currentLang === 'am'
      ? 'በደሬ ኢንስቲትዩት ሰልጥነው የራሳቸውን ስራ እና ሳሎን የከፈቱ ተማሪዎቻችን የተናገሩትን ይስሙ።'
      : 'Akkaataa leenjiin Dare jireenya barattoota keenyaa jijjiire dhaga\'aa.';

  const alumniLabel =
    currentLang === 'en' ? 'Alumni Stories' :
    currentLang === 'am' ? 'የተማሪዎቻችን ምስክሮች' :
    'Dhugaa Ba\'umsa Eebbifamtootaa';

  return (
    <section className="py-24 bg-[var(--bg-base)] relative border-t border-b border-[var(--border-subtle)] transition-colors duration-300 overflow-hidden">
      {/* Ambient glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[400px] bg-gold/5 blur-[140px] pointer-events-none rounded-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* ── Header ── */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center space-x-2 text-xs font-semibold tracking-widest uppercase text-gold-ink mb-3">
            <span>{alumniLabel}</span>
          </div>
          <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--text-primary)] leading-tight mb-4">
            {title}
          </h2>
          <p className="text-[var(--text-secondary)] text-base leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* ── Stories: 3D coverflow ── */}
        <Coverflow<Story>
          items={testimonialsData}
          lang={currentLang}
          label={title}
          autoplayMs={5500}
          getKey={(s) => s.id}
          getTitle={(s) => s.name}
          stageClassName="h-[400px] sm:h-[350px] [--cf-step:48%] sm:[--cf-step:62%] lg:[--cf-step:78%]"
          cardClassName="w-[86%] sm:w-[54%] lg:w-[38%] -ml-[43%] sm:-ml-[27%] lg:-ml-[19%]"
          renderCard={(s, { isCenter }) => (
            <figure
              className={`h-full bg-[var(--bg-surface)] border p-6 sm:p-7 flex flex-col justify-between rounded-2xl overflow-hidden transition-all duration-500 ${
                isCenter ? 'border-gold shadow-[0_0_24px_rgba(233,195,73,0.25)]' : 'border-gold/25'
              }`}
            >
              <div className="min-h-0">
                <Quote className="w-7 h-7 text-gold-ink/40 mb-3" aria-hidden />
                <div className="flex space-x-0.5 mb-3" role="img" aria-label={`${s.rating} / 5`}>
                  {[...Array(s.rating)].map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-gold text-gold-ink" aria-hidden />
                  ))}
                </div>
                <blockquote className="text-sm text-[var(--text-secondary)] leading-relaxed italic line-clamp-[8]">
                  &ldquo;{quoteOf(s)}&rdquo;
                </blockquote>
              </div>

              <figcaption className="flex items-center space-x-3 pt-4 mt-4 border-t border-[var(--border-subtle)]">
                <img
                  src={s.photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border-2 border-gold/60 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-serif font-bold text-sm text-[var(--text-primary)] truncate">{s.name}</h3>
                  <p className="text-[11px] font-semibold text-gold-ink truncate">{s.role}</p>
                  <p className="text-[10px] text-[var(--text-muted)] truncate">{s.program}</p>
                </div>
              </figcaption>
            </figure>
          )}
        />
      </div>
    </section>
  );
};
