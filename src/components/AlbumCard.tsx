"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { tempoFor } from "@/lib/tempo";
import { Cover } from "./ui";
import { BrandIcon, NoteI } from "./icons";
import MusicBorder from "./MusicBorder";

export default function AlbumCard() {
  const current = useStore((s) => s.current);
  const coverOnly = useStore((s) => s.coverOnly);
  const streamMode = useStore((s) => s.streamMode);
  const streamKind = useStore((s) => s.streamKind);
  const playing = useStore((s) => s.playing);
  const wrap = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  // 3D tilt follows the pointer
  useEffect(() => {
    const el = card.current;
    if (!el) return;
    const rx = gsap.quickTo(el, "rotationX", { duration: 0.6, ease: "power3.out" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.6, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      ry(nx * 22);
      rx(-ny * 16);
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // flip-in on each new track
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!wrap.current) return;
    gsap.fromTo(
      wrap.current,
      { scale: 0.7, opacity: 0, y: 40, rotate: -6 },
      { scale: 1, opacity: 1, y: 0, rotate: 0, duration: 0.9, ease: "elastic.out(1,0.65)" },
    );
  }, [current?.ytId]);

  // gentle floating
  useEffect(() => {
    const tw = gsap.to(card.current, { y: -10, duration: 3, repeat: -1, yoyo: true, ease: "sine.inOut" });
    return () => {
      tw.kill();
    };
  }, []);

  useEffect(() => {
    gsap.to(wrap.current, { scale: playing ? 1 : 0.94, duration: 0.6, ease: "power3.out" });
  }, [playing]);

  return (
    <div data-intro id="album" className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-[38%]" style={{ perspective: 900 }}>
      <div ref={wrap}>
        <div
          ref={card}
          className="glass relative isolate w-[min(190px,44vw)] rounded-[22px] p-2.5 sm:w-[210px]"
          style={{
            transformStyle: "preserve-3d",
            boxShadow: "0 30px 70px -20px hsl(var(--h) 100% 50% / .55), 0 0 calc(18px + var(--beat) * 34px) hsl(var(--h) 100% 55% / calc(.2 + var(--beat) * .4)), 0 0 0 calc(1px + var(--beat) * 1.5px) hsl(var(--h) 100% 70% / calc(.35 + var(--beat) * .45)), inset 0 1px 0 rgba(255,255,255,.3)",
            background: "linear-gradient(160deg,rgba(255,255,255,.2),rgba(255,255,255,.05))",
          }}
        >
          <MusicBorder radius={22} />
          <div className="relative z-10">
            {current ? (
              <Cover src={current.cover} seed={current.title} rounded="rounded-[14px]" className="aspect-square w-full" />
            ) : (
              <div className="grid aspect-square w-full place-items-center rounded-[14px] bg-gradient-to-b from-white/10 to-black/40 text-white/80">
                <NoteI size={64} />
              </div>
            )}
            <div className="px-1 pb-1 pt-2.5">
              <div className="truncate text-[13px] font-semibold leading-tight">{current ? current.title : "Ничего не играет"}</div>
              <div className="mt-0.5 truncate text-[11px] text-white/65">{current ? `${current.album ? current.album + " · " : ""}${current.artist}` : "Выберите трек в поиске"}</div>
              {current && streamMode ? (
                <div className="mt-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--accent)]">
                  {streamKind === "sc" && <BrandIcon id="soundcloud" size={14} />}
                  {streamKind === "sc" ? "Видео недоступно — играет SoundCloud" : "Видео недоступно — играет аудио"}
                </div>
              ) : (
                current && coverOnly && <div className="mt-1 text-[10px] font-medium uppercase tracking-wider text-[var(--accent)]">Клипа нет — играет с обложкой</div>
              )}
              {current && <div className="mt-1 text-[10px] tabular-nums text-white/45">♪ {tempoFor(current)} BPM</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
