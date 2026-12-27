"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui";
import { fmtTime } from "@/lib/types";
import { Cover } from "./ui";
import {
  BrandIcon,
  DotsI,
  HeartFillI,
  HeartI,
  HomeI,
  LinkI,
  LyricsI,
  MoonI,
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
  WaveI,
  VolumeI,
} from "./icons";

/** The hair-thin progress line of the reference pill — no numbers, a handle on hover only. */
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
    <div className="pill-progress-wrap relative mt-1.5">
    <div
      ref={bar}
      className="pill-progress touch-none"
      title={`${fmtTime(time)} / ${fmtTime(duration)}`}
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
      <span style={{ width: `${frac * 100}%` }} />
    </div>
      {/* the reference has no numbers on the line — they show on hover instead of disappearing */}
      <span className="pill-time">
        {fmtTime(drag != null ? drag * duration : time)} / {fmtTime(duration)}
      </span>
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
  const [menu, setMenu] = useState(false);
  const clear = useUi((u) => u.clear);

  useEffect(() => {
    if (!titleRef.current || !current) return;
    gsap.fromTo(titleRef.current.children, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.05, ease: "power3.out" });
  }, [current]);

  useEffect(() => {
    if (playBtn.current) gsap.fromTo(playBtn.current, { scale: 0.85 }, { scale: 1, duration: 0.45, ease: "back.out(3)" });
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

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.(".pill-menu, [aria-label=\"Ещё\"]")) return;
      setMenu(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const soundcloud = current?.source === "soundcloud" || s.streamKind === "sc";

  return (
    <div data-intro id="bar" className="fixed bottom-4 left-1/2 z-30 w-[min(690px,94vw)] -translate-x-1/2 sm:bottom-6">
      <div
        className={`pill bar-glass flex items-center gap-0.5 px-2 py-2 sm:px-2.5${idle ? " bar-idle" : ""}`}
        style={{
          boxShadow:
            "0 26px 60px -24px rgba(0,0,0,.9), 0 0 calc(10px + var(--beat) * 26px) hsl(var(--h) 100% 55% / calc(.1 + var(--beat) * .3)), inset 0 1px 0 rgba(255,255,255,.16)",
        }}
      >
        <button
          aria-label="Источник звука"
          className="pill-src mr-1"
          onClick={() => useStore.setState((st) => ({ sourceMenu: !st.sourceMenu, profileOpen: false }))}
        >
          <BrandIcon id={soundcloud ? "soundcloud" : "youtube"} size={17} />
        </button>

        <button aria-label="Перемешать" className={`pill-btn hide-sm ${shuffle ? "on" : ""}`} onClick={s.toggleShuffle}>
          <ShuffleI size={16} />
        </button>
        <button aria-label="Назад" className="pill-btn" onClick={s.prev}>
          <PrevI size={17} />
        </button>
        <button ref={playBtn} aria-label={playing ? "Пауза" : "Играть"} className="pill-play" onClick={s.toggle}>
          {buffering && playing ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          ) : playing ? (
            <PauseI size={19} />
          ) : (
            <PlayI size={19} />
          )}
        </button>
        <button aria-label="Вперёд" className="pill-btn" onClick={() => s.next(false)}>
          <NextI size={17} />
        </button>
        <button aria-label="Повтор" className={`pill-btn hide-sm ${repeat !== "off" ? "on" : ""}`} onClick={s.cycleRepeat}>
          {repeat === "one" ? <Repeat1I size={16} /> : <RepeatI size={16} />}
        </button>

        <div className="mx-1.5 flex min-w-0 flex-1 items-center gap-2.5">
          <Cover src={current?.cover} seed={current?.title ?? "x"} className="h-9 w-9 shrink-0" rounded="rounded-lg" />
          <div className="pill-meta">
            <div ref={titleRef} className="min-w-0">
              <div className="pill-title truncate">{current ? current.title : "Не играет"}</div>
              <div className="pill-sub truncate">
                {current ? `${current.artist}${current.album ? ` — ${current.album}` : ""}` : "Включите что-нибудь"}
              </div>
            </div>
            <Progress />
          </div>
        </div>

        <button aria-label="Нравится" className={`pill-btn ${isLiked ? "on" : ""}`} onClick={() => current && s.toggleLike(current)}>
          {isLiked ? <HeartFillI size={17} /> : <HeartI size={17} />}
        </button>
        <button
          aria-label="Моя волна"
          title="Моя волна"
          className={`pill-btn hide-sm ${s.waveActive || (s.panel === "home" && s.homeView.kind === "wave") ? "on" : ""}`}
          onClick={() => s.openHome({ kind: "wave" })}
        >
          <WaveI size={17} />
        </button>
        <div className="relative flex items-center">
          <button aria-label="Ещё" className={`pill-btn hide-sm ${menu ? "on" : ""}`} onClick={() => setMenu((v) => !v)}>
            <DotsI size={17} />
          </button>
          {menu && (
            <div className="pill-menu" role="menu">
              <button role="menuitem" onClick={() => { setMenu(false); s.setPanel("home"); }}>
                <HomeI size={15} /> Библиотека
              </button>
              <button role="menuitem" onClick={() => { setMenu(false); s.setPanel("search"); }}>
                <SearchI size={15} /> Поиск
              </button>
              <button role="menuitem" onClick={() => { setMenu(false); s.setPanel("import"); }}>
                <LinkI size={15} /> Перенос музыки
              </button>
            </div>
          )}
        </div>
        <button aria-label="Текст песни" className={`pill-btn hide-sm ${s.lyricsOpen ? "on" : ""}`} onClick={() => s.setLyrics(!s.lyricsOpen)}>
          <LyricsI size={17} />
        </button>
        <button aria-label="Эквалайзер" className={`pill-btn hide-md ${s.panel === "equalizer" ? "on" : ""}`} onClick={() => s.setPanel("equalizer")}>
          <SlidersI size={17} />
        </button>
        <button
          aria-label="Убрать всё лишнее"
          className={`pill-btn hide-md ${clear ? "on" : ""}`}
          onClick={() => useUi.getState().toggleClear()}
        >
          <MoonI size={17} />
        </button>
        <div className="group relative flex items-center">
          <button
            aria-label={volume === 0 ? "Включить звук" : "Громкость"}
            className="pill-btn"
            onClick={() => (volume > 0 ? s.setVolume(0) : s.setVolume(80))}
          >
            {volume === 0 ? <MuteI size={17} /> : <VolumeI size={17} />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => s.setVolume(Number(e.target.value))}
            aria-label="Уровень громкости"
            className="vol w-0 opacity-0 transition-all duration-300 group-hover:mr-1 group-hover:w-16 group-hover:opacity-100"
            style={{ ["--p" as string]: `${volume}%` }}
          />
        </div>
      </div>
    </div>
  );
}
