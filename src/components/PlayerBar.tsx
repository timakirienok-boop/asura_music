"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { fmtTime } from "@/lib/types";
import { Cover } from "./ui";
import MusicBorder from "./MusicBorder";
import {
  BrandIcon,
  HeartFillI,
  HeartI,
  HomeI,
  LinkI,
  LyricsI,
  MuteI,
  NextI,
  PauseI,
  PlayI,
  PrevI,
  Repeat1I,
  RepeatI,
  SearchI,
  ShuffleI,
  SlidersI,
  VolumeI,
  WaveI,
} from "./icons";

function Progress() {
  const time = useStore((s) => s.time);
  const duration = useStore((s) => s.duration);
  const seek = useStore((s) => s.seek);
  const [drag, setDrag] = useState<number | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const frac = drag ?? (duration ? Math.min(1, time / duration) : 0);

  const calc = (e: React.PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };

  return (
    <div className="flex items-center gap-2 text-[10px] tabular-nums text-white/65">
      <span className="w-7 text-right">{fmtTime(drag != null ? drag * duration : time)}</span>
      <div
        ref={bar}
        className="group relative h-4 flex-1 cursor-pointer touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(calc(e));
        }}
        onPointerMove={(e) => drag != null && setDrag(calc(e))}
        onPointerUp={(e) => {
          if (drag != null) seek(calc(e) * duration);
          setDrag(null);
        }}
      >
        <div className="absolute left-0 right-0 top-1/2 h-[4px] -translate-y-1/2 overflow-hidden rounded-full bg-white/20 transition-[height] group-hover:h-[6px]">
          <div className="h-full rounded-full" style={{ width: `${frac * 100}%`, background: "linear-gradient(90deg,#fff,hsl(var(--h) 100% 80%))", boxShadow: "0 0 12px hsl(var(--h) 100% 70%)" }} />
        </div>
        <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white shadow transition-transform group-hover:scale-100" style={{ left: `${frac * 100}%` }} />
      </div>
      <span className="w-7">{fmtTime(duration)}</span>
    </div>
  );
}

export default function PlayerBar() {
  const s = useStore();
  const { current, playing, buffering, repeat, shuffle, volume, liked } = s;
  const titleRef = useRef<HTMLDivElement>(null);
  const playBtn = useRef<HTMLButtonElement>(null);
  const isLiked = current ? !!liked[current.ytId] : false;
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (!titleRef.current || !current) return;
    gsap.fromTo(titleRef.current.children, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: "power3.out" });
  }, [current]);

  useEffect(() => {
    if (playBtn.current) gsap.fromTo(playBtn.current, { scale: 0.8 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
  }, [playing]);

  // "A player bar that stays out of the way": it steps back while you just listen,
  // and comes back the moment the pointer (or a key) touches the app.
  useEffect(() => {
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      setIdle(false);
      timer = window.setTimeout(() => setIdle(true), 5000);
    };
    arm();
    window.addEventListener("pointermove", arm, { passive: true });
    window.addEventListener("pointerdown", arm, { passive: true });
    window.addEventListener("wheel", arm, { passive: true });
    window.addEventListener("keydown", arm);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", arm);
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("wheel", arm);
      window.removeEventListener("keydown", arm);
    };
  }, []);

  return (
    <div data-intro id="bar" className="fixed bottom-4 left-1/2 z-30 w-[min(1000px,95vw)] -translate-x-1/2 sm:bottom-6">
      <div className={`glass-strong music-player bar-glass relative isolate flex items-center gap-1.5 rounded-[28px] px-2.5 py-2.5 sm:gap-2 sm:px-3${idle ? " bar-idle" : ""}`} style={{ boxShadow: "0 30px 80px -20px hsl(var(--h) 100% 50% / .5), 0 0 calc(14px + var(--beat) * 30px) hsl(var(--h) 100% 55% / calc(.18 + var(--beat) * .38)), inset 0 0 0 calc(1px + var(--beat) * 1px) hsl(var(--h) 100% 65% / calc(.12 + var(--beat) * .35)), inset 0 1px 0 rgba(255,255,255,.2)" }}>
        <MusicBorder radius={28} compact />
        <button aria-label="Источник" className="bar-src hit shrink-0 rounded-2xl p-1.5" onClick={() => useStore.setState((st) => ({ sourceMenu: !st.sourceMenu, profileOpen: false, panel: st.sourceMenu ? st.panel : st.panel === "import" ? null : st.panel }))}>
          <BrandIcon id="youtube" size={30} />
        </button>

        <div className="bar-ctl flex shrink-0 items-center">
          <button aria-label="Назад" className="icon-btn" onClick={s.prev}>
            <PrevI size={22} />
          </button>
          <button ref={playBtn} aria-label="Играть" className="grid h-11 w-11 place-items-center rounded-full bg-white text-black transition-transform hover:scale-105" onClick={s.toggle}>
            {buffering && playing ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-black/20 border-t-black" /> : playing ? <PauseI size={22} /> : <PlayI size={22} />}
          </button>
          <button aria-label="Вперёд" className="icon-btn" onClick={() => s.next(false)}>
            <NextI size={22} />
          </button>
          <button aria-label="Повтор" className={`icon-btn hide-sm ${repeat !== "off" ? "on" : ""}`} onClick={s.cycleRepeat}>
            {repeat === "one" ? <Repeat1I size={18} /> : <RepeatI size={18} />}
          </button>
          <button aria-label="Перемешать" className={`icon-btn hide-sm ${shuffle ? "on" : ""}`} onClick={s.toggleShuffle}>
            <ShuffleI size={18} />
          </button>
        </div>

        <div className="bar-info mx-1 flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white/[0.06] px-2.5 py-1.5">
          <Cover src={current?.cover} seed={current?.title ?? "x"} className="h-11 w-11 shrink-0" rounded="rounded-lg" />
          <div className="min-w-0 flex-1">
            <div ref={titleRef} className="flex min-w-0 items-baseline gap-2">
              <span className="truncate text-[14px] font-semibold leading-tight">{current ? current.title : "Не играет"}</span>
              <span className="hide-sm truncate text-[12px] text-white/60">{current ? current.artist : "Включите что-нибудь"}</span>
            </div>
            <div className="show-xs">
              <span className="block truncate text-[11px] leading-tight text-white/60">{current ? current.artist : "Включите что-нибудь"}</span>
            </div>
            <Progress />
          </div>
        </div>

        <div className="bar-act flex shrink-0 items-center">
          <button aria-label="Моя волна" className={`icon-btn hide-sm ${s.waveActive || (s.panel === "home" && s.homeView.kind === "wave") ? "on" : ""}`} onClick={() => s.openHome({ kind: "wave" })}>
            <WaveI size={20} />
          </button>
          <button aria-label="Эквалайзер" className={`icon-btn hide-sm ${s.panel === "equalizer" ? "on" : ""}`} onClick={() => s.setPanel("equalizer")}>
            <SlidersI size={20} />
          </button>
          <button aria-label="Нравится" className={`icon-btn ${isLiked ? "on" : ""}`} onClick={() => current && s.toggleLike(current)}>
            {isLiked ? <HeartFillI size={20} /> : <HeartI size={20} />}
          </button>
          <button aria-label="Поиск" className={`icon-btn ${s.panel === "search" ? "on" : ""}`} onClick={() => s.setPanel("search")}>
            <SearchI size={20} />
          </button>
          <button aria-label="Субтитры" className={`icon-btn hide-sm ${s.lyricsOpen ? "on" : ""}`} onClick={() => s.setLyrics(!s.lyricsOpen)}>
            <LyricsI size={20} />
          </button>
          <button aria-label="Библиотека" className={`icon-btn ${s.panel === "home" ? "on" : ""}`} onClick={() => s.setPanel("home")}>
            <HomeI size={20} />
          </button>
          <button aria-label="Перенос музыки" className={`icon-btn hide-sm ${s.panel === "import" ? "on" : ""}`} onClick={() => s.setPanel("import")}>
            <LinkI size={20} />
          </button>
          <div className="group hide-md relative flex items-center">
            <button aria-label="Громкость" className="icon-btn" onClick={() => s.setVolume(volume > 0 ? 0 : 80)}>
              {volume === 0 ? <MuteI size={20} /> : <VolumeI size={20} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => s.setVolume(Number(e.target.value))}
              className="vol w-0 opacity-0 transition-all duration-300 group-hover:mr-2 group-hover:w-20 group-hover:opacity-100"
              style={{ ["--p" as string]: `${volume}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
