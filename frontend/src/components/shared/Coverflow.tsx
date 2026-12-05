import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { Language } from '../../types';

/* ── 3D coverflow carousel (design system: Coverflow) ───────────────────────
   Every card sits at the stage centre and is moved by one transform built from
   its circular offset to the active card. Sections supply the card content. */

const PERSPECTIVE = 1000;   // px: lower = stronger 3D
const ROTATE_DEG = 35;      // side-card turn per step (capped at 2 steps)
const SCALE_STEP = 0.15;    // each step away shrinks the card by 15%
const VISIBLE_SIDE = 2;     // cards shown on each side of the centre
const SWIPE_PX = 50;        // a drag this long changes card
const FLICK_PX_PER_MS = 0.4; // ...or a shorter, fast flick
const AXIS_LOCK_PX = 8;      // movement before deciding "horizontal swipe" vs "page scroll"
const TRANSITION = 'transform 700ms cubic-bezier(.22,.61,.36,1), opacity 700ms ease';

/** Shortest signed distance from the active card, wrapping around the ring. `active` may be
 *  fractional while a card is being dragged. */
export function circularOffset(index: number, active: number, count: number): number {
  let d = index - active;
  if (d > count / 2) d -= count;
  if (d < -count / 2) d += count;
  return d;
}

/** 1 at the centre, 0.85 one step out, 0.6 two steps out, then fading to 0, continuous
 *  so dragged cards fade smoothly. */
function cardOpacity(abs: number): number {
  if (abs <= 1) return 1 - 0.15 * abs;
  if (abs <= VISIBLE_SIDE) return 0.85 - (abs - 1) * 0.25;
  return Math.max(0, 0.6 * (VISIBLE_SIDE + 1 - abs));
}

function cardStyle(offset: number): React.CSSProperties {
  const abs = Math.abs(offset);
  const turn = Math.min(abs, 2) * ROTATE_DEG * -Math.sign(offset);
  return {
    // --cf-step: gap between cards as a % of the card's own width (set on the stage)
    transform: `translateX(calc(var(--cf-step) * ${offset})) scale(${Math.max(1 - abs * SCALE_STEP, 0.4)}) rotateY(${turn}deg)`,
    zIndex: 10 - Math.round(abs),
    opacity: String(cardOpacity(abs)),
  };
}

const T = {
  prev: { en: 'Previous', am: 'ያለፈው', om: 'Duraa' },
  next: { en: 'Next', am: 'ቀጣይ', om: 'Itti aanu' },
  goTo: { en: 'Go to', am: 'ወደ', om: 'Gara' },
  pause: { en: 'Pause slideshow', am: 'ስላይድ ትዕይንቱን አቁም', om: 'Agarsiisa dhaabi' },
  play: { en: 'Play slideshow', am: 'ስላይድ ትዕይንቱን ጀምር', om: 'Agarsiisa jalqabi' },
  of: { en: 'of', am: 'ከ', om: 'keessaa' },
} as const;

export interface CoverflowProps<T> {
  items: T[];
  lang: Language;
  /** Accessible name of the carousel, e.g. "Student success stories". */
  label: string;
  getKey: (item: T) => string;
  /** Short name of one item, used in slide and "Go to" labels. */
  getTitle: (item: T) => string;
  /** The card's content. Only the centre card is interactive; side cards become "go to" buttons. */
  renderCard: (item: T, state: { isCenter: boolean; index: number }) => React.ReactNode;
  /** Stage height and card spacing, e.g. "h-[300px] [--cf-step:60%] lg:[--cf-step:75%]". */
  stageClassName: string;
  /** Card width plus a negative left margin of half that width, e.g. "w-[80%] -ml-[40%]". */
  cardClassName: string;
  autoplayMs?: number;
  /** Extra pause condition, e.g. a lightbox or an expanded card. */
  paused?: boolean;
  /** Changing this value returns the carousel to the first card (e.g. a category filter). */
  resetKey?: string;
  onActiveChange?: (index: number) => void;
}

export function Coverflow<T>({
  items, lang, label, getKey, getTitle, renderCard, stageClassName, cardClassName,
  autoplayMs = 4500, paused = false, resetKey, onActiveChange,
}: CoverflowProps<T>) {
  const t = (k: keyof typeof T) => T[k][lang];
  const count = items.length;
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const reduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activeRef = useRef(active);
  activeRef.current = active;
  const drag = useRef<{
    id: number; x0: number; y0: number; t0: number; axis: 'x' | 'y' | null; dx: number; stepPx: number; frame: number;
  } | null>(null);
  const suppressClick = useRef(false);

  const select = useCallback((i: number) => setActive(((i % count) + count) % count), [count]);
  const go = useCallback((delta: number) => {
    if (count > 1) setActive(a => (a + delta + count) % count);
  }, [count]);

  useEffect(() => { setActive(0); }, [resetKey]);
  useEffect(() => { if (active >= count) setActive(0); }, [active, count]);
  useEffect(() => { onActiveChange?.(active); }, [active, onActiveChange]);

  // Auto-play: never under reduced motion; paused on hover, keyboard focus, a hidden tab,
  // the Pause button, or the caller's own condition.
  const playing = !reduceMotion && !userPaused && !hovered && !focusWithin && !dragging && !paused && count > 1;
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') go(1);
    }, autoplayMs);
    return () => window.clearInterval(id);
  }, [playing, go, autoplayMs]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  };
  /* ── Swipe / drag ────────────────────────────────────────────────────
     The cards follow the finger (or mouse) in 3D, then settle on the nearest card. Styles are
     written straight to the card elements during the drag so React doesn't re-render each frame;
     on release the same values React will render are written back, so nothing is left stale. */

  /** Pixels the finger must travel to move one card: the gap between neighbouring cards. */
  const measureStep = () => {
    const stage = stageRef.current;
    const card = cardRefs.current[activeRef.current];
    if (!stage || !card) return 200;
    const pct = parseFloat(getComputedStyle(stage).getPropertyValue('--cf-step')) || 60;
    return Math.max(40, (card.offsetWidth * pct) / 100);
  };

  const paint = (position: number, withTransition: boolean) => {
    cardRefs.current.forEach((el, i) => {
      if (!el) return;
      const st = cardStyle(circularOffset(i, position, count));
      el.style.transition = withTransition && !reduceMotion ? TRANSITION : 'none';
      el.style.transform = st.transform as string;
      el.style.opacity = st.opacity as string;
      el.style.zIndex = String(st.zIndex);
    });
  };

  const endDrag = (commit: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    cancelAnimationFrame(d.frame);
    setDragging(false);
    if (d.axis !== 'x') return;
    const steps = d.dx / d.stepPx;
    const fast = Math.abs(d.dx) / Math.max(1, performance.now() - d.t0) > FLICK_PX_PER_MS;
    let move = 0;
    if (commit && (Math.abs(d.dx) > SWIPE_PX || (fast && Math.abs(d.dx) > 20))) {
      // Swipe left (dx < 0) → next card; a long drag can cover several cards.
      move = -Math.sign(d.dx) * Math.max(1, Math.round(Math.abs(steps)));
    }
    const target = (((activeRef.current + move) % count) + count) % count;
    paint(target, true); // glide from where the finger left off
    if (move) setActive(target);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (count < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    suppressClick.current = false;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), axis: null, dx: 0, stepPx: 0, frame: 0 };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.axis) {
      if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; } // vertical: let the page scroll
      d.axis = 'x';
      d.stepPx = measureStep();
      d.x0 = e.clientX; // start from here so the cards don't jump by the lock distance
      d.t0 = performance.now();
      suppressClick.current = true; // a swipe is never also a click on a card
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragging(true);
      return;
    }
    d.dx = e.clientX - d.x0;
    cancelAnimationFrame(d.frame);
    d.frame = requestAnimationFrame(() => {
      if (drag.current === d) paint(activeRef.current - d.dx / d.stepPx, false);
    });
  };

  const onPointerUp = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) endDrag(true); };
  const onPointerCancel = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) endDrag(false); };
  const onClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); suppressClick.current = false; }
  };

  const navBtn =
    'touch-target inline-flex items-center justify-center rounded-full border border-gold/40 bg-tile text-gold-ink ' +
    'hover:bg-gold hover:text-[#0F0F10] hover:border-gold transition-colors';
  // More than 6 dots plus three buttons outgrow a 343px phone row: show a "3 / 7" counter there instead.
  const compactDots = count > 6;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      // Hover pauses only for a real mouse: on touch screens a tap fakes a hover that never ends.
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHovered(false); }}
      // Keyboard focus pauses; a tap or click (which also focuses) does not.
      onFocus={(e) => { if ((e.target as HTMLElement).matches(':focus-visible')) setFocusWithin(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocusWithin(false); }}
    >
      <div
        tabIndex={0}
        onKeyDown={onKeyDown}
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()} // no ghost-image drag of photos and links
        aria-live={playing ? 'off' : 'polite'}
        // pan-y: vertical swipes still scroll the page; horizontal ones belong to the carousel.
        // Also on every descendant: browsers only read touch-action up to the nearest scroll
        // container, so a scrollable area inside a card would otherwise swallow the swipe.
        className={`relative mx-auto rounded-2xl touch-pan-y [&_*]:touch-pan-y ${dragging ? 'select-none cursor-grabbing' : 'cursor-grab'} ${stageClassName}`}
        style={{ perspective: `${PERSPECTIVE}px` }}
      >
        {items.map((item, i) => {
          const offset = circularOffset(i, active, count);
          const isCenter = offset === 0;
          const hidden = Math.abs(offset) > VISIBLE_SIDE;
          return (
            <div
              key={getKey(item)}
              ref={(el) => { cardRefs.current[i] = el; }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} ${t('of')} ${count}: ${getTitle(item)}`}
              aria-hidden={hidden || undefined}
              className={`absolute top-0 left-1/2 h-full ${cardClassName}`}
              style={{
                ...cardStyle(offset),
                transformStyle: 'preserve-3d',
                transition: reduceMotion ? 'none' : TRANSITION,
                pointerEvents: hidden ? 'none' : 'auto',
              }}
            >
              {/* Side cards are inert (no focus, no clicks inside); one button on top centres them. */}
              <div className="h-full" inert={!isCenter} aria-hidden={!isCenter || undefined}>
                {renderCard(item, { isCenter, index: i })}
              </div>
              {!isCenter && !hidden && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => select(i)}
                  aria-label={`${t('goTo')} ${i + 1}: ${getTitle(item)}`}
                  className="absolute inset-0 rounded-2xl bg-[var(--bg-base)]/40 cursor-pointer"
                />
              )}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3 sm:gap-4">
          <button type="button" onClick={() => go(-1)} aria-label={t('prev')} className={navBtn}>
            <ChevronLeft className="w-5 h-5" aria-hidden />
          </button>

          <div className={compactDots ? 'hidden sm:flex items-center' : 'flex items-center'}>
            {items.map((item, i) => (
              <button
                key={getKey(item)}
                type="button"
                onClick={() => select(i)}
                aria-label={`${t('goTo')} ${i + 1}: ${getTitle(item)}`}
                aria-current={i === active ? 'true' : undefined}
                className="group inline-flex items-center justify-center w-7 h-11"
              >
                <span className={`block h-2 rounded-full transition-all duration-500 ${
                  i === active ? 'w-6 bg-gold' : 'w-2 bg-[var(--text-muted)] group-hover:bg-gold/70'
                }`} />
              </button>
            ))}
          </div>
          {compactDots && (
            <span className="sm:hidden min-w-[4.5rem] text-center text-xs font-mono text-[var(--text-secondary)]" aria-hidden>
              {active + 1} / {count}
            </span>
          )}

          <button type="button" onClick={() => go(1)} aria-label={t('next')} className={navBtn}>
            <ChevronRight className="w-5 h-5" aria-hidden />
          </button>

          {!reduceMotion && (
            <button
              type="button"
              onClick={() => setUserPaused(p => !p)}
              aria-label={userPaused ? t('play') : t('pause')}
              aria-pressed={userPaused}
              className={navBtn}
            >
              {userPaused ? <Play className="w-4 h-4" aria-hidden /> : <Pause className="w-4 h-4" aria-hidden />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
