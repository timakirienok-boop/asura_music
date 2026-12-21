"use client";
import { useEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { Cover, Equalizer } from "./ui";
import { TrackRow } from "./cards";
import { PauseI, PlayI, SparkI, WaveI } from "./icons";

export default function WaveFeed() {
  const catalog = useStore((s) => s.catalog);
  const likedTracks = useStore((s) => s.likedTracks);
  const artists = useStore((s) => s.artists);
  const current = useStore((s) => s.current);
  const queue = useStore((s) => s.queue);
  const index = useStore((s) => s.index);
  const waveActive = useStore((s) => s.waveActive);
  const playing = useStore((s) => s.playing);
  const startWave = useStore((s) => s.startWave);
  const stopWave = useStore((s) => s.stopWave);
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);

  const visible = useMemo(() => {
    if (!waveActive) return [];
    const start = Math.max(0, index - 2);
    return queue.slice(start, start + 18).map((t, offset) => ({ track: t, index: start + offset }));
  }, [queue, index, waveActive]);

  useEffect(() => {
    if (!root.current) return;
    const ctx = gsap.context(() => {
      if (waveActive && hero.current) {
        gsap.fromTo(
          hero.current,
          { opacity: 0.35, scale: 0.96, rotate: -1.5 },
          { opacity: 1, scale: 1, rotate: 0, duration: 0.75, ease: "expo.out" },
        );
      }
      gsap.fromTo(
        gsap.utils.toArray("[data-wave-row]", root.current),
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.4, stagger: 0.035, ease: "power3.out" },
      );
    }, root);
    return () => ctx.revert();
  }, [waveActive, playing, current?.ytId, index]);

  const refresh = () => {
    if (!catalog.length) return;
    startWave();
  };

  return (
    <div ref={root} className="wave-feed">
      <div data-stagger className="relative overflow-hidden rounded-[24px] border border-white/12 bg-white/[0.055] p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full opacity-40 blur-3xl" style={{ background: "var(--accent-glow)" }} />
        <div className="relative flex items-center gap-4">
          <div ref={hero} className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-[22px] ring-1 ring-white/20" style={{ boxShadow: "0 16px 45px -15px var(--accent-glow)" }}>
            <Cover src={current?.cover} seed={current?.title ?? "Моя волна"} className="h-full w-full" rounded="rounded-[22px]" />
            {waveActive && <div className="absolute inset-0 grid place-items-center bg-black/25"><Equalizer active={playing} h={26} /></div>}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]"><SparkI size={14} /> Персональная лента</div>
            <div className="mt-1 font-display text-[28px] font-semibold leading-none">Моя волна</div>
            <div className="mt-2 truncate text-[12.5px] text-white/55">
              {waveActive && current ? `${current.title} · ${current.artist}` : "Музыка под ваши лайки, исполнителей и текущее настроение"}
            </div>
          </div>
          <div className="hidden sm:flex h-12 items-end gap-[3px]" aria-hidden="true">
            {Array.from({ length: 18 }).map((_, i) => (
              <span
                key={i}
                data-wave-bar
                className={`w-[3px] origin-bottom rounded-full ${waveActive && playing ? "wave-bar-live" : ""}`}
                style={{
                  height: `${22 + ((i * 29) % 72)}%`,
                  background: "linear-gradient(to top,var(--accent),#fff)",
                  animationDelay: `${(i % 7) * -0.09}s`,
                  animationDuration: `${0.65 + (i % 5) * 0.08}s`,
                }}
              />
            ))}
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-2">
          <button className="btn-accent flex items-center gap-2 !py-2.5 !px-4 text-[13px]" onClick={refresh} disabled={!catalog.length}>
            {waveActive ? <SparkI size={16} /> : <PlayI size={16} />}{waveActive ? "Обновить волну" : "Запустить волну"}
          </button>
          {waveActive && (
            <button className="hit rounded-[14px] border border-white/15 px-4 py-2.5 text-[13px] font-semibold text-white/70" onClick={stopWave}>
              <PauseI size={14} className="mr-1 inline" /> Остановить
            </button>
          )}
          <span className="ml-auto text-[11px] text-white/40">{catalog.length} треков в каталоге</span>
        </div>
        <div className="pointer-events-none relative mt-4 flex h-9 items-end gap-[3px] sm:hidden" aria-hidden="true">
          {Array.from({ length: 32 }).map((_, i) => (
            <span
              key={i}
              data-wave-bar
              className={`flex-1 origin-bottom rounded-full ${waveActive && playing ? "wave-bar-live" : ""}`}
              style={{
                height: `${18 + ((i * 37) % 76)}%`,
                background: "linear-gradient(to top,var(--accent),#fff)",
                animationDelay: `${(i % 8) * -0.08}s`,
                animationDuration: `${0.7 + (i % 6) * 0.06}s`,
              }}
            />
          ))}
        </div>
      </div>

      {!waveActive ? (
        <div data-stagger className="mt-5 grid place-items-center gap-3 py-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"><WaveI size={28} /></div>
          <div className="font-display text-[22px] font-semibold">Волна ещё не запущена</div>
          <p className="max-w-[360px] text-[13px] leading-relaxed text-white/50">Нажмите «Запустить волну» — мы подберём следующие треки из каталога с учётом ваших лайков и текущего трека.</p>
        </div>
      ) : visible.length ? (
        <div className="mt-4 flex flex-col">
          <div className="mb-2 flex items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">
            <span>Далее в волне</span><span>{queue.length} в очереди</span>
          </div>
          {visible.map(({ track, index: i }) => (
            <div data-wave-row key={`${track.ytId}-${i}`}>
              <TrackRow t={track} i={i} onPlay={() => useStore.getState().play(queue, i, true)} />
            </div>
          ))}
        </div>
      ) : (
        <div className="py-8 text-center text-white/50">Подбираем треки для волны…</div>
      )}
      {waveActive && <div className="pb-2 pt-3 text-center text-[11px] text-white/35">Лента продлевается автоматически по мере прослушивания</div>}
    </div>
  );
}
