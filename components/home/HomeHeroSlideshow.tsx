"use client";

import Image from "next/image";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import type { HomepageHeroImage } from "@/config/homepage";
import { getSwipeDirection, getWrappedSlideIndex } from "@/lib/home-hero-swipe.mjs";
import type { Locale } from "@/lib/i18n";
import styles from "./HomeHero.module.css";

type Props = {
  images: readonly HomepageHeroImage[];
  locale: Locale;
  onActiveIndexChange?: (index: number) => void;
};

export function HomeHeroSlideshow({ images, locale, onActiveIndexChange }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [readyForLazySlides, setReadyForLazySlides] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pendingSlideSrc, setPendingSlideSrc] = useState<string | null>(null);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const pointerStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const suppressedClickRef = useRef<{ x: number; y: number } | null>(null);
  const loadedSlideSourcesRef = useRef(new Set<string>());
  const imagesRef = useRef(images);
  const pendingSlideSrcRef = useRef<string | null>(null);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const loadLater = () => setReadyForLazySlides(true);
    if (document.readyState === "complete") {
      const id = window.setTimeout(loadLater, 0);
      return () => window.clearTimeout(id);
    }
    window.addEventListener("load", loadLater, { once: true });
    return () => window.removeEventListener("load", loadLater);
  }, []);

  useEffect(() => {
    onActiveIndexChange?.(reducedMotion ? 0 : activeIndex);
  }, [activeIndex, onActiveIndexChange, reducedMotion]);

  useEffect(() => {
    if (reducedMotion || paused || !readyForLazySlides || pendingSlideSrc !== null || images.length < 2) return;
    const interval = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % images.length);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [images.length, paused, pendingSlideSrc, readyForLazySlides, reducedMotion]);

  useEffect(() => () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  }, []);

  const pause = () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    setPaused(true);
  };

  const resumeAfterIdle = () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), 5000);
  };

  const jumpTo = (index: number) => {
    const target = images[index];
    if (reducedMotion || !target) return;

    pause();
    resumeAfterIdle();
    setReadyForLazySlides(true);

    if (loadedSlideSourcesRef.current.has(target.src)) {
      pendingSlideSrcRef.current = null;
      setPendingSlideSrc(null);
      setActiveIndex(index);
    } else {
      pendingSlideSrcRef.current = target.src;
      setPendingSlideSrc(target.src);
    }
  };

  const moveBy = (delta: -1 | 1) => {
    if (reducedMotion || images.length < 2) return;
    const pendingIndex = pendingSlideSrc
      ? images.findIndex((image) => image.src === pendingSlideSrc)
      : -1;
    const currentIndex = pendingIndex >= 0 ? pendingIndex : activeIndex;
    jumpTo(getWrappedSlideIndex(currentIndex, delta, images.length));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) {
      pointerStartRef.current = null;
      return;
    }
    if (reducedMotion || images.length < 2 || event.button !== 0) return;

    suppressedClickRef.current = null;
    pointerStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    pause();
    resumeAfterIdle();

    try {
      if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId);
    } catch {
      // The pointer may no longer be active if capture is unavailable.
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    pointerStartRef.current = null;

    const direction = getSwipeDirection(start.x, start.y, event.clientX, event.clientY);
    if (!direction || reducedMotion) return;

    const suppressedClick = { x: event.clientX, y: event.clientY };
    suppressedClickRef.current = suppressedClick;
    window.setTimeout(() => {
      if (suppressedClickRef.current === suppressedClick) suppressedClickRef.current = null;
    }, 500);
    moveBy(direction === "next" ? 1 : -1);
  };

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerStartRef.current?.pointerId === event.pointerId) {
      pointerStartRef.current = null;
    }
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    const suppressedClick = suppressedClickRef.current;
    if (!suppressedClick) return;
    suppressedClickRef.current = null;

    if (event.detail === 0) return;
    if (Math.abs(event.clientX - suppressedClick.x) > 32 || Math.abs(event.clientY - suppressedClick.y) > 32) return;

    event.preventDefault();
    event.stopPropagation();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (reducedMotion || images.length < 2) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveBy(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      moveBy(1);
    }
  };

  if (!images.length) return null;

  const visibleImages = reducedMotion || !readyForLazySlides ? images.slice(0, 1) : images;
  const displayedIndex = reducedMotion ? 0 : activeIndex;

  return (
    <div
      ref={regionRef}
      className={styles.slideshow}
      role="region"
      aria-label="Mezzanail nail work"
      onMouseEnter={pause}
      onMouseLeave={resumeAfterIdle}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onClickCapture={handleClickCapture}
      onKeyDown={handleKeyDown}
      onFocusCapture={pause}
      onBlurCapture={(event) => {
        if (!regionRef.current?.contains(event.relatedTarget as Node | null)) {
          resumeAfterIdle();
        }
      }}
    >
      <div className={styles.slides}>
        {visibleImages.map((image, index) => {
          const active = index === displayedIndex;
          return (
            <div
              key={image.src}
              className={active ? styles.slideActive : styles.slide}
              aria-hidden={!active}
            >
              <Image
                src={image.src}
                alt={image.alt[locale]}
                fill
                priority={index === 0}
                loading={index === 0 || pendingSlideSrc === image.src ? undefined : "lazy"}
                onLoad={() => {
                  loadedSlideSourcesRef.current.add(image.src);
                  if (pendingSlideSrcRef.current !== image.src) return;

                  pendingSlideSrcRef.current = null;
                  setPendingSlideSrc(null);
                  const currentIndex = imagesRef.current.findIndex(({ src }) => src === image.src);
                  if (currentIndex >= 0 && !reducedMotion) setActiveIndex(currentIndex);
                }}
                sizes="(max-width: 430px) 100vw, (max-width: 900px) 520px, 560px"
                className={styles.image}
                style={{ objectPosition: image.objectPosition ?? "60% 70%" }}
              />
            </div>
          );
        })}
        <div className={styles.topGradient} aria-hidden="true" />
      </div>

      {!reducedMotion && images.length > 1 ? (
        <div className={styles.dots} aria-label="Choose nail work slide">
          {images.map((image, index) => (
            <button
              key={image.src}
              type="button"
              className={index === activeIndex ? styles.dotActive : styles.dotButton}
              aria-label={`Show slide ${index + 1}`}
              aria-current={index === activeIndex ? "true" : undefined}
              onClick={() => jumpTo(index)}
            >
              <span className={styles.dot} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
