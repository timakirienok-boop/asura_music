"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";

const STEPS = [
  [0, "Пробуждаем звук"],
  [22, "Загружаем каталог исполнителей"],
  [50, "Подключаем видеоплеер и клипы"],
  [78, "Прогреваем обложки"],
  [94, "Почти готово"],
] as const;

/** Premium loading screen with restrained GSAP entrances and a subtle floating mark. */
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
  const content = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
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
    const contentEl = content.current;
    const markEl = mark.current;
    const statusEl = status.current;
    if (!rootEl || !contentEl || !markEl) return;

    const started = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let shown = 0;
    let step = -1;
    let exiting = false;
    let exitTimeline: gsap.core.Timeline | null = null;

    const ambient = reduced
      ? null
      : gsap.to(markEl, { y: -5, duration: 1.8, repeat: -1, yoyo: true, ease: "sine.inOut", delay: 1 });
    const ctx = gsap.context(() => {
      if (reduced) return;
      const letters = gsap.utils.toArray<HTMLElement>("[data-loader-letter]", rootEl);
      gsap.timeline()
        .fromTo(markEl, { opacity: 0, scale: 0.6, rotate: -30 }, { opacity: 1, scale: 1, rotate: 0, duration: 0.85, ease: "back.out(1.7)" }, 0)
        .fromTo(letters, { opacity: 0, y: 24, rotateX: -65 }, { opacity: 1, y: 0, rotateX: 0, duration: 0.65, stagger: 0.07, ease: "power3.out" }, 0.18)
        .fromTo(".preloader-tagline", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.55, ease: "power2.out" }, 0.45)
        .fromTo(".preloader-progress", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, 0.55);
    }, root);

    const finish = () => {
      rootEl.style.display = "none";
      cbs.current.onDone();
    };
    const exit = () => {
      if (exiting) return;
      exiting = true;
      window.clearInterval(timer);
      ambient?.kill();
      cbs.current.onReveal();
      rootEl.style.pointerEvents = "none";
      exitTimeline = gsap.timeline({ onComplete: finish });
      exitTimeline
        .to(contentEl, { opacity: 0, y: -16, duration: reduced ? 0.01 : 0.45, ease: "power2.in" }, 0)
        .to(rootEl, { opacity: 0, duration: reduced ? 0.01 : 0.65, ease: "power2.inOut" }, reduced ? 0 : 0.2);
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
        if (statusEl) {
          statusEl.textContent = STEPS[step][1];
          if (!reduced) {
            gsap.fromTo(statusEl, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out", overwrite: true, clearProps: "transform,opacity" });
          }
        }
      }
      if (value >= 99.6) exit();
    };
    const timer = window.setInterval(tick, 50);
    tick();
    return () => {
      window.clearInterval(timer);
      ambient?.kill();
      exitTimeline?.kill();
      if (statusEl) gsap.killTweensOf(statusEl);
      ctx.revert();
    };
  }, []);

  return (
    <div ref={root} className="preloader" role="status" aria-live="polite">
      <div className="preloader-aurora" aria-hidden="true" />
      <div className="preloader-grid" aria-hidden="true" />
      <div ref={content} className="preloader-content">
        <div ref={mark} className="preloader-mark" aria-hidden="true">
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
        <div className="preloader-wordmark" aria-label="AURA">
          {"AURA".split("").map((letter, i) => (
            <span key={i} data-loader-letter aria-hidden="true">{letter}</span>
          ))}
        </div>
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
