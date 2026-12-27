"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { Cover } from "./ui";

/**
 * "Continue Playing" of the reference player: a flat glass list on the wallpaper, the row
 * that is playing lifted into a lighter plate with a hot accent and a little equalizer,
 * and the rest of the list dissolving towards the bottom.
 */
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

  // The playing row glides into view whenever the track changes.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !queue.length || index < 0) return;
    const row = el.children[index] as HTMLElement | undefined;
    if (!row) return;
    const target = row.offsetTop - el.clientHeight / 2 + row.offsetHeight / 2;
    gsap.to(el, { scrollTop: Math.max(0, target), duration: 0.9, ease: "power3.inOut", overwrite: true });
  }, [current?.ytId, index, queue]);

  // Wheel → an inertial glide instead of a jumpy step.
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
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onDown = (e: React.PointerEvent) => {
    const el = scroller.current;
    if (!el) return;
    drag.current = { on: true, y: e.clientY, top: el.scrollTop, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = scroller.current;
    if (!d.on || !el) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 4) d.moved = true;
    if (d.moved) el.scrollTop = d.top - dy;
  };
  const onUp = useCallback(() => {
    drag.current.on = false;
  }, []);

  const source = useStore((s) => s.streamKind);
  const sourceLabel = current?.source === "soundcloud" || source === "sc" ? "SoundCloud" : "YouTube";

  return (
    <aside data-intro id="queue" className="cp-col select-none">
      <div className="cp-head">
        <div className="flex shrink-0 items-center -space-x-2.5">
          {list.slice(0, 2).map((t) => (
            <Cover
              key={t.ytId}
              src={t.cover}
              seed={t.title}
              className="cp-thumb ring-1 ring-black/50"
              rounded="rounded-[7px]"
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="cp-title">{queue.length ? "Продолжить" : "Для вас"}</div>
          <div className="cp-sub truncate">{queue.length ? `Далее · ${sourceLabel}` : "Нажмите, чтобы включить"}</div>
        </div>
      </div>

      <div
        ref={scroller}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
        className="cp-scroll"
        style={{ touchAction: "pan-y" }}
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
              className={`cp-row${active ? " is-active" : ""}`}
            >
              <Cover src={t.cover} seed={t.title} className="cp-thumb" rounded="rounded-[7px]" />
              <div className="min-w-0 flex-1">
                <div className="cp-row-t truncate">{t.title}</div>
                <div className="cp-row-a truncate">{t.artist}</div>
              </div>
              {active && (
                <span className="cp-bars" aria-hidden="true">
                  {[0, 1, 2, 3].map((k) => (
                    <i
                      key={k}
                      style={{ animationDelay: `${k * 130}ms`, animationPlayState: playing ? "running" : "paused" }}
                    />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
