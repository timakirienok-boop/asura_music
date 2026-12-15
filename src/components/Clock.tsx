"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

export default function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  const colon = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const tw = gsap.to(colon.current, { opacity: 0.25, duration: 0.5, repeat: -1, yoyo: true, ease: "sine.inOut", repeatDelay: 0.5 });
    return () => {
      tw.kill();
    };
  }, []);

  const h = now ? String(now.getHours()) : "0";
  const m = now ? String(now.getMinutes()).padStart(2, "0") : "00";
  const date = now
    ? now.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())
    : "";

  // full-width box (no CSS translate): GSAP animates this element, and centring a
  // translated element with GSAP breaks on odd pixel widths
  return (
    <div data-intro id="clock" className="pointer-events-none fixed inset-x-0 top-[3.5vh] z-10 text-center select-none">
      <div className="mb-1 text-[13px] font-medium tracking-[0.22em] text-white/80 uppercase sm:text-[15px]" style={{ textShadow: "0 2px 14px rgba(0,0,0,.6)" }}>
        {date}
      </div>
      <div className="clock font-display flex items-center justify-center" style={{ fontSize: "clamp(110px, 25vh, 270px)" }}>
        <span>{h}</span>
        <span ref={colon} className="mx-[0.03em] -translate-y-[0.04em] text-[0.55em]">
          :
        </span>
        <span>{m}</span>
      </div>
    </div>
  );
}
