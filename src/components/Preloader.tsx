"use client";
import { useEffect, useRef } from "react";

const STEPS = [
  [0, "Пробуждаем звук"],
  [22, "Загружаем каталог исполнителей"],
  [50, "Подключаем видеоплеер и клипы"],
  [78, "Прогреваем обложки"],
  [94, "Почти готово"],
] as const;

/**
 * Lightweight premium loading screen. Progress is painted directly to two DOM nodes;
 * there are no infinite GSAP timelines, large blurred blobs or equalizer animations.
 */
export default function Preloader({
  progress,
  onReveal,
  onDone,
}: {
  progress: number;
  onReveal: () => void;
  onDone: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const real = useRef(0);
  const cbs = useRef({ onReveal, onDone });

  useEffect(() => {
    cbs.current = { onReveal, onDone };
  }, [onReveal, onDone]);

  useEffect(() => {
    real.current = progress * 100;
  }, [progress]);

  useEffect(() => {
    const rootEl = root.current;
    if (!rootEl) return;
    const started = performance.now();
    let shown = 0;
    let step = -1;
    let exiting = false;
    let finishTimer = 0;

    const finish = () => {
      rootEl.style.display = "none";
      cbs.current.onDone();
    };
    const exit = () => {
      if (exiting) return;
      exiting = true;
      window.clearInterval(timer);
      cbs.current.onReveal();
      rootEl.style.pointerEvents = "none";
      rootEl.style.transition = "opacity 700ms cubic-bezier(.4,0,.2,1)";
      rootEl.style.opacity = "0";
      finishTimer = window.setTimeout(finish, 720);
    };
    const tick = () => {
      if (exiting) return;
      const cap = Math.min(100, ((performance.now() - started) / 2600) * 100);
      const target = Math.min(real.current, cap);
      shown += (target - shown) * 0.16;
      if (target - shown < 0.05) shown = target;
      const value = Math.min(100, shown);
      if (bar.current) bar.current.style.transform = `scaleX(${value / 100})`;
      if (counter.current) counter.current.textContent = String(Math.round(value)).padStart(2, "0");
      let nextStep = 0;
      STEPS.forEach(([threshold], i) => {
        if (value >= threshold) nextStep = i;
      });
      if (nextStep !== step) {
        step = nextStep;
        if (status.current) status.current.textContent = STEPS[step][1];
      }
      if (value >= 99.6) exit();
    };
    const timer = window.setInterval(tick, 50);
    tick();
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(finishTimer);
    };
  }, []);

  return (
    <div ref={root} className="preloader" role="status" aria-live="polite">
      <div className="preloader-aurora" aria-hidden="true" />
      <div className="preloader-grid" aria-hidden="true" />
      <div className="preloader-content">
        <div className="preloader-mark" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none">
            <defs>
              <linearGradient id="aura-loader-gradient" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
                <stop stopColor="#f5e7c6" />
                <stop offset="0.48" stopColor="#d8b36a" />
                <stop offset="1" stopColor="#9b87ff" />
              </linearGradient>
            </defs>
            <path d="M24 4 43 24 24 44 5 24 24 4Z" stroke="url(#aura-loader-gradient)" strokeWidth="1.5" />
            <path d="m20 15 14 9-14 9V15Z" fill="url(#aura-loader-gradient)" />
          </svg>
        </div>
        <div className="preloader-wordmark">AURA</div>
        <div className="preloader-tagline">медиаплеер нового поколения</div>
        <div className="preloader-progress">
          <div className="preloader-track">
            <div ref={bar} className="preloader-bar" />
          </div>
          <div className="preloader-meta">
            <div ref={status} className="preloader-status">Пробуждаем звук</div>
            <div className="preloader-count">
              <span ref={counter}>00</span><span>%</span>
            </div>
          </div>
        </div>
      </div>
      <div className="preloader-footer">ЗВУК · БЕЗ ГРАНИЦ</div>
    </div>
  );
}
