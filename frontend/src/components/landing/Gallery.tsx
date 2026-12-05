import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { galleryItems } from '../../data/instituteData';
import { GalleryItem, Language } from '../../types';
import { Coverflow } from '../shared/Coverflow';

interface GalleryProps {
  currentLang: Language;
}

const T = {
  prev: { en: 'Previous photo', am: 'ያለፈው ምስል', om: 'Suuraa duraa' },
  next: { en: 'Next photo', am: 'ቀጣይ ምስል', om: 'Suuraa itti aanu' },
  open: { en: 'Open full screen', am: 'ሙሉ ገጽ ክፈት', om: 'Guutuu banuu' },
  close: { en: 'Close', am: 'ዝጋ', om: 'Cufi' },
  gallery: { en: 'Campus photo gallery', am: 'የተቋሙ የምስል ማዕከል', om: 'Gaalarii suuraa mooraa' },
} as const;

export const Gallery: React.FC<GalleryProps> = ({ currentLang }) => {
  const t = (k: keyof typeof T) => T[k][currentLang];
  const titleOf = (item: GalleryItem) =>
    currentLang === 'en' ? item.title : currentLang === 'am' ? item.amharicTitle : (item.oromoTitle || item.title);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const categories = [
    { id: 'all', label: currentLang === 'en' ? 'All Moments' : currentLang === 'am' ? 'ሁሉም' : 'Hunda' },
    { id: 'hair', label: currentLang === 'en' ? 'Hair Styling' : currentLang === 'am' ? 'የፀጉር አሰራር' : 'Rifeensa' },
    { id: 'barber', label: currentLang === 'en' ? 'Barbering' : currentLang === 'am' ? 'ባርበሪንግ' : 'Baarbarii' },
    { id: 'makeup', label: currentLang === 'en' ? 'Makeup Art' : currentLang === 'am' ? 'ሜካፕ' : 'Mikaappii' },
    { id: 'nails', label: currentLang === 'en' ? 'Nail Art' : currentLang === 'am' ? 'ጥፍር አርት' : 'Qoollee (Nail)' },
    { id: 'classroom', label: currentLang === 'en' ? 'Classroom & Graduation' : currentLang === 'am' ? 'የመማሪያ ክፍል እና ምረቃ' : 'Kutaa & Eebba' },
  ];

  const items = activeCategory === 'all'
    ? galleryItems
    : galleryItems.filter(item => item.category === activeCategory);
  const count = items.length;

  // Lightbox: focus in and out, keyboard, focus trap, no page scroll behind it.
  const openLightbox = (index: number, trigger: HTMLElement) => {
    lastTrigger.current = trigger;
    setLightboxIndex(index);
  };
  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    lastTrigger.current?.focus();
  }, []);

  useEffect(() => {
    if (lightboxIndex === null) return;
    closeBtnRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && dialogRef.current) {
        const f = dialogRef.current.querySelectorAll<HTMLElement>('button');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!dialogRef.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      } else if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') setLightboxIndex(i => (i === null ? i : (i + 1) % count));
      else if (e.key === 'ArrowLeft') setLightboxIndex(i => (i === null ? i : (i - 1 + count) % count));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxIndex, count, closeLightbox]);

  return (
    <section id="gallery" className="py-24 bg-section relative transition-colors duration-300 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center space-x-2 text-xs font-semibold tracking-widest uppercase text-gold-ink mb-2">
            <span>{currentLang === 'en' ? 'Academy Showcase' : currentLang === 'am' ? 'የተቋሙ ምስሎች' : 'Mul\'isa Dhaabbataa'}</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-ink leading-tight mb-4">
            {currentLang === 'en' ? 'Campus & Training Gallery' : currentLang === 'am' ? 'የተግባር ልምምድ እና የተማሪዎች ምስሎች' : 'Gaalarii Shaakalaa fi Barattootaa'}
          </h2>

          <p className="text-body text-base">
            {currentLang === 'en'
              ? 'Take a glimpse inside our state-of-the-art training labs, live model practice sessions, and graduation celebrations.'
              : currentLang === 'am'
              ? 'በደሬ ኢንስቲትዩት ያለውን ዘመናዊ የመማሪያ አካባቢ፣ የተግባር ልምምዶችን እና የምረቃ ስነ-ስርዓቶችን ይመልከቱ።'
              : 'Mooraa leenjii ammayyaa fi eebba barattootaa keenyaa daawwadhaa.'}
          </p>
        </div>

        {/* Category filter */}
        <div className="flex items-center justify-center flex-wrap gap-2 mb-10">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-4 py-2 min-h-[44px] text-xs uppercase tracking-wider font-semibold transition-all ${
                activeCategory === cat.id
                  ? 'bg-[#111111] dark:bg-gold text-white dark:text-black border border-[#111111] dark:border-gold shadow'
                  : 'bg-tile text-body border border-gold/30 hover:border-gold'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* 3D coverflow */}
        <Coverflow
          items={items}
          lang={currentLang}
          label={t('gallery')}
          getKey={(item) => item.id}
          getTitle={titleOf}
          resetKey={activeCategory}
          paused={lightboxIndex !== null}
          stageClassName="h-[260px] sm:h-[360px] lg:h-[440px] select-none [--cf-step:52%] sm:[--cf-step:58%] lg:[--cf-step:62%]"
          cardClassName="w-[74%] sm:w-[56%] lg:w-[46%] -ml-[37%] sm:-ml-[28%] lg:-ml-[23%]"
          renderCard={(item, { isCenter, index }) => (
            <button
              type="button"
              aria-label={`${t('open')}: ${titleOf(item)}`}
              onClick={(e) => openLightbox(index, e.currentTarget)}
              className={`relative block w-full h-full overflow-hidden rounded-2xl border bg-tile transition-shadow duration-700 ${
                isCenter ? 'border-gold shadow-[0_0_24px_rgba(233,195,73,0.35)] cursor-zoom-in' : 'border-gold/30'
              }`}
            >
              <img src={item.image} alt="" referrerPolicy="no-referrer" draggable={false} className="w-full h-full object-cover" />
              {isCenter && (
                <span className="surface-dark absolute inset-x-0 bottom-0 p-4 sm:p-6 text-left bg-gradient-to-t from-black/85 via-black/45 to-transparent">
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-serif font-bold text-base sm:text-xl text-white leading-tight">{titleOf(item)}</span>
                    <Maximize2 className="w-4 h-4 shrink-0 text-gold-ink" aria-hidden />
                  </span>
                  <span className="hidden sm:block mt-1 text-xs text-gray-300 line-clamp-2">{item.description}</span>
                </span>
              )}
            </button>
          )}
        />
      </div>

      {/* Full-screen lightbox */}
      <AnimatePresence>
        {lightboxIndex !== null && items[lightboxIndex] && (
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={titleOf(items[lightboxIndex])}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => { if (e.target === e.currentTarget) closeLightbox(); }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 surface-dark p-4 backdrop-blur-md"
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeLightbox}
              aria-label={t('close')}
              className="touch-target absolute top-4 right-4 sm:top-6 sm:right-6 p-2 text-white hover:text-gold-ink"
            >
              <X className="w-8 h-8" aria-hidden />
            </button>

            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setLightboxIndex((lightboxIndex - 1 + count) % count)}
                  aria-label={t('prev')}
                  className="touch-target absolute left-2 sm:left-4 p-3 text-white bg-black/50 hover:bg-gold hover:text-black transition-colors"
                >
                  <ChevronLeft className="w-6 h-6" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex((lightboxIndex + 1) % count)}
                  aria-label={t('next')}
                  className="touch-target absolute right-2 sm:right-4 p-3 text-white bg-black/50 hover:bg-gold hover:text-black transition-colors"
                >
                  <ChevronRight className="w-6 h-6" aria-hidden />
                </button>
              </>
            )}

            <div className="max-w-4xl w-full max-h-[85vh] flex flex-col items-center">
              <img
                src={items[lightboxIndex].image}
                alt={titleOf(items[lightboxIndex])}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] object-contain border-2 border-gold/50"
              />
              <div className="mt-4 text-center text-white">
                <h3 className="font-serif text-xl font-bold text-gold-ink">{titleOf(items[lightboxIndex])}</h3>
                <p className="text-xs text-gray-300 mt-1 max-w-lg">{items[lightboxIndex].description}</p>
                <p className="text-[11px] text-gray-400 mt-2 font-mono">{lightboxIndex + 1} / {count}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
