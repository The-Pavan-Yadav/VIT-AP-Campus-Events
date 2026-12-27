import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { clampAutoplaySeconds } from '../../lib/featuredEvents';
import { CampusEvent } from '../../types';
import { FeaturedEventCard } from './FeaturedEventCard';

interface FeaturedCarouselProps {
  events: CampusEvent[];
  autoplayIntervalSec: number;
  variant: 'mobile' | 'desktop';
}

export function FeaturedCarousel({
  events,
  autoplayIntervalSec,
  variant,
}: FeaturedCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  const count = events.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const intervalMs = clampAutoplaySeconds(autoplayIntervalSec) * 1000;

  useEffect(() => {
    if (safeIndex !== activeIndex) {
      setActiveIndex(safeIndex);
    }
  }, [activeIndex, safeIndex]);

  useEffect(() => {
    if (count <= 1 || paused) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % count);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [count, paused, intervalMs]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  if (count === 0) return null;

  const pauseBrieflyAfterInteraction = () => {
    setPaused(true);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setPaused(false);
      resumeTimerRef.current = null;
    }, intervalMs);
  };

  const goPrev = () => {
    if (count <= 1) return;
    pauseBrieflyAfterInteraction();
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    pauseBrieflyAfterInteraction();
    setActiveIndex((prev) => (prev + 1) % count);
  };

  const goToIndex = (index: number) => {
    if (count <= 1) return;
    pauseBrieflyAfterInteraction();
    setActiveIndex(((index % count) + count) % count);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;

    if (startX !== null && endX !== null && count > 1) {
      const delta = endX - startX;
      if (delta <= -40) {
        goNext();
        return;
      }
      if (delta >= 40) {
        goPrev();
        return;
      }
    }
    pauseBrieflyAfterInteraction();
  };

  const isMobile = variant === 'mobile';

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured Events"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className={isMobile ? 'px-3 flex flex-col gap-2' : 'flex flex-col gap-gutter-sm'}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2
            className={
              isMobile
                ? 'font-title text-[14px] leading-5 font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface'
                : 'font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface'
            }
          >
            Featured Events
          </h2>

          {count > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous featured event"
                className="relative inline-flex items-center justify-center w-8 h-8 md:w-7 md:h-7 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors after:absolute after:-inset-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  chevron_left
                </span>
              </button>
              <span className="font-mono text-[10.5px] md:text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums px-1">
                {safeIndex + 1} / {count}
              </span>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next featured event"
                className="relative inline-flex items-center justify-center w-8 h-8 md:w-7 md:h-7 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors after:absolute after:-inset-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          )}
        </div>

        {!isMobile && (
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1 font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            View full calendar
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        )}
      </div>

      {/* Single-Card Viewport Track */}
      <div
        className={`w-full ${isMobile ? '' : 'md:max-w-[660px]'} overflow-hidden touch-pan-y`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {events.map((ev, idx) => (
            <div
              key={ev.id}
              aria-hidden={idx !== safeIndex}
              inert={idx !== safeIndex ? true : undefined}
              className="w-full shrink-0"
            >
              <FeaturedEventCard event={ev} priority={idx === 0} />
            </div>
          ))}
        </div>
      </div>

      {count > 1 && (
        <div
          className={`flex items-center ${isMobile ? 'justify-center' : 'justify-center md:max-w-[660px]'} gap-1`}
          aria-label="Featured event pagination"
        >
          {events.map((ev, idx) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => goToIndex(idx)}
              aria-label={`Featured slide ${idx + 1}`}
              aria-current={idx === safeIndex ? 'true' : undefined}
              className="inline-flex items-center justify-center py-2 px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 rounded-full"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-state-change ${
                  idx === safeIndex
                    ? 'w-5 bg-light-primary dark:bg-dark-primary'
                    : 'w-1.5 bg-light-outline-variant dark:bg-dark-outline-variant hover:bg-light-outline dark:hover:bg-dark-outline'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
