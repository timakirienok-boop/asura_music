"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import gsap from "gsap";
import { paletteFor } from "@/lib/color";
import { NoteI } from "./icons";

/** Mounts children with a GSAP enter animation and plays an exit animation before unmounting. */
export function Presence({
  open,
  children,
  className = "",
  style,
  origin = "bottom",
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  origin?: "bottom" | "left" | "center" | "right";
}) {
  const [mounted, setMounted] = useState(open);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !mounted) return;
    if (open) {
      const from =
        origin === "left" ? { x: -40, y: 0 } : origin === "right" ? { x: 40, y: 0 } : origin === "center" ? { x: 0, y: 14 } : { x: 0, y: 36 };
      gsap.killTweensOf(el);
      gsap.fromTo(
        el,
        { opacity: 0, scale: 0.94, filter: "blur(10px)", ...from },
        { opacity: 1, scale: 1, x: 0, y: 0, filter: "blur(0px)", duration: 0.55, ease: "expo.out", clearProps: "filter" },
      );
      const items = el.querySelectorAll("[data-stagger]");
      if (items.length)
        gsap.fromTo(items, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, stagger: { each: 0.035, amount: 0.5 }, ease: "power3.out", delay: 0.08 });
    } else {
      gsap.killTweensOf(el);
      gsap.to(el, {
        opacity: 0,
        scale: 0.96,
        y: origin === "left" ? 0 : 20,
        x: origin === "left" ? -30 : origin === "right" ? 30 : 0,
        filter: "blur(8px)",
        duration: 0.28,
        ease: "power2.in",
        onComplete: () => setMounted(false),
      });
    }
  }, [open, mounted, origin]);

  if (!mounted) return null;
  // The positioned root (className / style) is never touched by GSAP: centring with CSS
  // `translate: -50%` on an animated element breaks whenever its width is an odd number of px.
  return (
    <div className={className} style={style}>
      <div ref={ref} style={{ opacity: 0 }}>
        {children}
      </div>
    </div>
  );
}

export function Cover({
  src,
  seed,
  className = "",
  rounded = "rounded-xl",
}: {
  src?: string;
  seed: string;
  className?: string;
  rounded?: string;
}) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  const pal = paletteFor(seed);
  if (!src || bad)
    return (
      <div
        className={`grid place-items-center overflow-hidden text-white/70 ${rounded} ${className}`}
        style={{ background: `linear-gradient(135deg,hsl(${pal.h} 85% 55%),hsl(${pal.h2} 85% 35%))` }}
      >
        <NoteI size={22} />
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} className={`object-cover ${rounded} ${className}`} />
  );
}

export function Equalizer({ active = true, h = 14 }: { active?: boolean; h?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = ref.current?.querySelectorAll("span");
    if (!bars) return;
    const tw = gsap.to(bars, {
      scaleY: () => 0.2 + Math.random() * 0.8,
      duration: 0.35,
      repeat: -1,
      yoyo: true,
      stagger: 0.1,
      ease: "sine.inOut",
    });
    if (!active) tw.pause();
    return () => {
      tw.kill();
    };
  }, [active]);
  return (
    <span ref={ref} className="eq inline-flex items-end gap-[2px]" style={{ height: h }}>
      <span style={{ height: "100%" }} />
      <span style={{ height: "100%" }} />
      <span style={{ height: "100%" }} />
    </span>
  );
}

/** Horizontal scroller which maps the wheel to horizontal movement. */
export function HScroll({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  return (
    <div ref={ref} className={`scroll-x ${className}`}>
      {children}
    </div>
  );
}
