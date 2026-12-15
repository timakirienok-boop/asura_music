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
  const topPanel = useRef<HTMLDivElement>(null);
  const botPanel = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const st = useRef({ real: 0, cap: 0, shown: 0, step: 0, exiting: false });
  const cbs = useRef({ onReveal, onDone });
  cbs.current = { onReveal, onDone };

  useEffect(() => {
    st.current.real = progress * 100;
  }, [progress]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const s = st.current;

      // ---------- intro ----------
      const tl = gsap.timeline();
      tl.from(".pl-ring", { strokeDashoffset: 340, duration: 1.4, ease: "power3.inOut" })
        .from(".pl-ring-glow", { opacity: 0, duration: 1 }, 0.2)
        .from(".pl-tri", { scale: 0, transformOrigin: "50% 50%", rotate: -90, duration: 0.8, ease: "back.out(2.4)" }, 0.7)
        .from(".pl-letter", { yPercent: 120, duration: 0.9, ease: "expo.out", stagger: 0.08 }, 0.6)
        .from(".pl-sub", { opacity: 0, y: 12, duration: 0.7, ease: "power2.out" }, 1.2)
        .from(".pl-meter", { opacity: 0, scaleX: 0.6, duration: 0.8, ease: "power3.out" }, 1)
        .from(".pl-eq i", { scaleY: 0.1, duration: 0.5, stagger: 0.04, ease: "back.out(3)" }, 0.9);

      gsap.to(s, { cap: 100, duration: 2.8, ease: "power1.inOut", delay: 0.3 });

      // ---------- ambience ----------
      gsap.to(".pl-ring-spin", { rotate: 360, duration: 9, repeat: -1, ease: "none", transformOrigin: "50% 50%" });
      gsap.to(".pl-eq i", {
        scaleY: () => 0.25 + Math.random() * 0.75,
        duration: 0.45,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
        stagger: { each: 0.05, repeat: -1, from: "center" },
        delay: 1.4,
      });
      gsap.utils.toArray<HTMLElement>(".pl-blob").forEach((b, i) => {
        gsap.to(b, {
          x: () => gsap.utils.random(-160, 160),
          y: () => gsap.utils.random(-120, 120),
          scale: () => gsap.utils.random(0.8, 1.4),
          duration: 4 + i,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
      gsap.to(".pl-pulse", { scale: 2.6, opacity: 0, duration: 2.4, repeat: -1, stagger: 0.8, ease: "power2.out" });

      // ---------- progress ticker ----------
      const tick = () => {
        const target = Math.min(s.real, s.cap);
        s.shown += (target - s.shown) * 0.1;
        if (target - s.shown < 0.05) s.shown = target;
        const v = Math.min(100, s.shown);
        if (bar.current) bar.current.style.transform = `scaleX(${v / 100})`;
        if (counter.current) counter.current.textContent = String(Math.round(v)).padStart(2, "0");
        let idx = 0;
        STEPS.forEach(([t], i) => {
          if (v >= t) idx = i;
        });
        if (idx !== s.step && status.current) {
          s.step = idx;
          gsap.fromTo(status.current, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" });
          status.current.textContent = STEPS[idx][1];
        }
        if (v >= 99.6 && !s.exiting) {
          s.exiting = true;
          gsap.ticker.remove(tick);
          exit();
        }
      };

      const exit = () => {
        gsap.killTweensOf(".pl-eq i");
        const out = gsap.timeline({ delay: 0.25 });
        out
          .to(".pl-eq i", { scaleY: 0.1, duration: 0.3, stagger: 0.02 })
          .to(".pl-letter", { yPercent: -120, duration: 0.6, stagger: 0.05, ease: "power3.in" }, 0)
          .to([".pl-sub", ".pl-meter", ".pl-status"], { opacity: 0, y: -14, duration: 0.4, ease: "power2.in" }, 0.05)
          .to(".pl-logo", { scale: 1.5, opacity: 0, duration: 0.7, ease: "power3.in" }, 0.2)
          .fromTo(line.current, { scaleX: 0, opacity: 1 }, { scaleX: 1, duration: 0.55, ease: "expo.out" }, 0.55)
          .to(content.current, { opacity: 0, duration: 0.4 }, 0.8)
          .call(() => cbs.current.onReveal(), [], 1.05)
          .to(topPanel.current, { yPercent: -101, duration: 1.15, ease: "expo.inOut" }, 1.05)
          .to(botPanel.current, { yPercent: 101, duration: 1.15, ease: "expo.inOut" }, 1.05)
          .to(line.current, { opacity: 0, duration: 0.5 }, 1.3)
          .call(() => {
            if (root.current) root.current.style.display = "none";
            cbs.current.onDone();
          });
      };

      gsap.ticker.add(tick);
      return () => gsap.ticker.remove(tick);
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} className="fixed inset-0 z-[100] overflow-hidden">
      <div ref={topPanel} className="absolute inset-x-0 top-0 h-1/2 bg-[#05040a]" />
      <div ref={botPanel} className="absolute inset-x-0 bottom-0 h-1/2 bg-[#05040a]" />
      <div
        ref={line}
        className="absolute left-0 right-0 top-1/2 h-[3px] -translate-y-1/2 opacity-0"
        style={{ background: "linear-gradient(90deg,transparent,#ff5fa2,#ffd1e6,#ff5fa2,transparent)", boxShadow: "0 0 40px 6px rgba(255,95,162,.7)", transformOrigin: "center" }}
      />

      <div ref={content} className="absolute inset-0 grid place-items-center">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="pl-blob absolute left-[8%] top-[12%] h-[48vmax] w-[48vmax] rounded-full opacity-50 blur-[110px]" style={{ background: "radial-gradient(circle,#ff2d8d,transparent 65%)" }} />
          <div className="pl-blob absolute right-[4%] top-[30%] h-[44vmax] w-[44vmax] rounded-full opacity-45 blur-[110px]" style={{ background: "radial-gradient(circle,#6a3cff,transparent 65%)" }} />
          <div className="pl-blob absolute bottom-[-10%] left-[30%] h-[40vmax] w-[40vmax] rounded-full opacity-35 blur-[110px]" style={{ background: "radial-gradient(circle,#00c2ff,transparent 65%)" }} />
          <div
            className="absolute inset-0 opacity-[0.12]"
            style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.5) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.5) 1px,transparent 1px)", backgroundSize: "64px 64px", maskImage: "radial-gradient(circle at center,#000,transparent 65%)", WebkitMaskImage: "radial-gradient(circle at center,#000,transparent 65%)" }}
          />
        </div>

        <div className="relative flex flex-col items-center">
          <div className="pl-logo relative grid h-[150px] w-[150px] place-items-center">
            {[0, 1, 2].map((i) => (
              <span key={i} className="pl-pulse absolute inset-6 rounded-full border border-[#ff5fa2]/60" />
            ))}
            <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full overflow-visible">
              <defs>
                <linearGradient id="plg" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#ff5fa2" />
                  <stop offset="0.55" stopColor="#a65bff" />
                  <stop offset="1" stopColor="#35c8ff" />
                </linearGradient>
              </defs>
              <g className="pl-ring-spin">
                <circle className="pl-ring-glow" cx="60" cy="60" r="54" fill="none" stroke="url(#plg)" strokeWidth="8" opacity="0.28" style={{ filter: "blur(8px)" }} />
                <circle className="pl-ring" cx="60" cy="60" r="54" fill="none" stroke="url(#plg)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="340" strokeDashoffset="0" />
              </g>
              <path className="pl-tri" d="M48 38v44l36-22Z" fill="url(#plg)" />
            </svg>
          </div>

          <div className="mt-7 flex overflow-hidden px-2 font-display text-[64px] font-extralight leading-none tracking-[0.34em] text-white sm:text-[88px]" style={{ paddingLeft: "0.34em" }}>
            {"AURA".split("").map((c, i) => (
              <span key={i} className="pl-letter inline-block">
                {c}
              </span>
            ))}
          </div>
          <div className="pl-sub mt-3 text-[11px] uppercase tracking-[0.5em] text-white/45">медиаплеер нового поколения</div>

          <div className="pl-eq mt-8 flex h-8 items-end gap-[5px]">
            {Array.from({ length: 17 }).map((_, i) => (
              <i key={i} className="block w-[3px] origin-bottom rounded-full" style={{ height: "100%", background: "linear-gradient(to top,#ff5fa2,#a65bff)" }} />
            ))}
          </div>

          <div className="pl-meter mt-8 w-[min(380px,78vw)]">
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
              <div ref={bar} className="h-full w-full origin-left rounded-full" style={{ transform: "scaleX(0)", background: "linear-gradient(90deg,#ff5fa2,#a65bff,#35c8ff)", boxShadow: "0 0 18px 2px rgba(255,95,162,.7)" }} />
            </div>
            <div className="mt-3 flex items-baseline justify-between text-white/55">
              <div ref={status} className="pl-status text-[12px] tracking-wide">
                Пробуждаем звук
              </div>
              <div className="font-display text-[22px] font-extralight tabular-nums text-white">
                <span ref={counter}>00</span>
                <span className="ml-0.5 text-[11px] text-white/40">%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
