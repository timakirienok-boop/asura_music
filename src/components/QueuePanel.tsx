"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { Cover, Equalizer } from "./ui";

/** A calm 3D ribbon: wheel/drag scrolling, with the current track gliding to the centre. */
export default function QueuePanel() {
  const queue = useStore((s) => s.queue);
  const index = useStore((s) => s.index);
  const current = useStore((s) => s.current);
  const playing = useStore((s) => s.playing);
  const catalog = useStore((s) => s.catalog);
  const play = useStore((s) => s.play);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef({ on: false, y: 0, top: 0, moved: false });

  const suggestions = useMemo(() => {
    const hash = (value: string) => {
      let h = 0;
      for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0;
      return h;
    };
    return [...catalog].sort((a, b) => hash(a.ytId) - hash(b.ytId)).slice(0, 40);
  }, [catalog]);

  const list = queue.length ? queue : suggestions;

  // Recalculate only on scroll/list changes, never on an idle animation-frame loop.
  const applyTransforms = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.scrollTop + el.clientHeight / 2;
    const half = el.clientHeight / 2 || 1;
    for (const row of Array.from(el.children) as HTMLElement[]) {
      // Layout positions avoid feedback from transformed bounding rectangles.
      const d = Math.max(-1.4, Math.min(1.4, (row.offsetTop + row.offsetHeight / 2 - mid) / half));
      const a = Math.abs(d);
      row.style.transform = `perspective(900px) translateX(${(a * a * 22).toFixed(1)}px) rotateY(${(d * 24).toFixed(1)}deg) scale(${(1 - a * 0.11).toFixed(3)})`;
      row.style.opacity = String(Math.max(0.22, 1 - a * 0.7).toFixed(2));
    }
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    applyTransforms();
    el.addEventListener("scroll", applyTransforms, { passive: true });
    return () => el.removeEventListener("scroll", applyTransforms);
  }, [applyTransforms, list]);

  // Current track glides to the centre whenever it changes.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !queue.length || index < 0) return;
    const row = el.children[index] as HTMLElement | undefined;
    if (!row) return;
    const target = row.offsetTop - el.clientHeight / 2 + row.offsetHeight / 2;
    gsap.to(el, {
      scrollTop: Math.max(0, target),
      duration: 0.9,
      ease: "power3.inOut",
      overwrite: true,
      onUpdate: applyTransforms,
    });
  }, [current?.ytId, index, queue, applyTransforms]);

  // Wheel → smooth inertial scroll, with transforms updated only while scrolling.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      gsap.to(el, {
        scrollTop: el.scrollTop + e.deltaY * 1.2,
        duration: 0.5,
        ease: "power2.out",
        overwrite: true,
        onUpdate: applyTransforms,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyTransforms]);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { on: true, y: e.clientY, top: scroller.current!.scrollTop, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.on) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 4) d.moved = true;
    if (d.moved) {
      scroller.current!.scrollTop = d.top - dy;
      applyTransforms();
    }
  };
  const onUp = () => {
    drag.current.on = false;
  };

  return (
    <aside
      data-intro
      id="queue"
      className="hide-md fixed left-5 top-1/2 z-10 w-[270px] -translate-y-[46%] select-none"
    >
      <div className="queue-tilt">
        <div className="mb-1 px-3">
          <div className="text-[14px] font-semibold tracking-tight">{queue.length ? "Продолжить" : "Для вас"}</div>
          <div className="text-[11px] text-white/55">{queue.length ? "Крутите колесом мыши" : "Нажмите, чтобы включить"}</div>
        </div>
        <div
          ref={scroller}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
          className="flex max-h-[62vh] cursor-grab flex-col gap-1 overflow-y-scroll py-[24vh] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            touchAction: "pan-y",
            maskImage: "linear-gradient(to bottom,transparent,#000 18%,#000 82%,transparent)",
            WebkitMaskImage: "linear-gradient(to bottom,transparent,#000 18%,#000 82%,transparent)",
          }}
        >
          {list.map((t, i) => {
            const active = queue.length > 0 && i === index && current?.ytId === t.ytId;
            return (
              <button
                key={t.ytId + i}
                onClick={() => {
                  if (drag.current.moved) return;
                  play(list, i);
                }}
                style={{
                  transformOrigin: "left center",
                  ...(active ? { background: "linear-gradient(90deg,hsl(var(--h) 90% 60% / .55),hsl(var(--h2) 90% 60% / .2))", borderColor: "hsl(var(--h) 100% 75% / .5)" } : {}),
                }}
                className={`hit group flex shrink-0 items-center gap-3 rounded-2xl px-2.5 py-2 text-left ${active ? "glass" : ""}`}
              >
                <div className="relative h-10 w-10 shrink-0">
                  <Cover src={t.cover} seed={t.title} className="h-10 w-10" rounded="rounded-lg" />
                  {active && (
                    <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/45">
                      <Equalizer active={playing} h={14} />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium leading-tight">{t.title}</div>
                  <div className="truncate text-[11px] text-white/60">{t.artist}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
