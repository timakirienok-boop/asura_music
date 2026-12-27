"use client";
import { useEffect, useState } from "react";

export default function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(new Date()));
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(id);
    };
  }, []);

  const h = now ? String(now.getHours()) : "0";
  const m = now ? String(now.getMinutes()).padStart(2, "0") : "00";
  const date = now
    ? now.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())
    : "";

  // A static colon avoids a perpetual GSAP tween on every frame of the player.
  return (
    <div data-intro id="clock" className="pointer-events-none fixed inset-x-0 top-[3.4vh] z-10 text-center select-none">
      <div className="clock-date mb-2 text-[11px] font-medium uppercase sm:text-[12.5px]" style={{ textShadow: "0 2px 14px rgba(0,0,0,.6)" }}>
        {date}
      </div>
      <div className="clock font-display flex items-center justify-center" style={{ fontSize: "clamp(88px, 19vh, 214px)" }}>
        <span>{h}</span>
        <span className="mx-[0.03em] -translate-y-[0.04em] text-[0.55em] opacity-70">:</span>
        <span>{m}</span>
      </div>
    </div>
  );
}
