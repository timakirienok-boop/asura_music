"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui";
import { loadYouTubeAPI, ytCtl } from "@/lib/ytplayer";
import { keepAlive, mountKeepAlive } from "@/lib/keepalive";
import { useKeyboardInset } from "@/lib/keyboard";
import BackgroundAudio from "@/lib/bgaudio";
import Preloader from "./Preloader";
import Stage from "./Stage";
import Clock from "./Clock";
import CoverFlow from "./CoverFlow";
import DockButtons from "./DockButtons";
import AppIcon from "./AppIcon";
import QueuePanel from "./QueuePanel";
import PlayerBar from "./PlayerBar";
import SourceMenu from "./SourceMenu";
import ProfilePanel from "./ProfilePanel";
import LyricsPanel from "./LyricsPanel";
import ScHost from "./ScHost";
import SearchPanel from "./SearchPanel";
import HomePanel from "./HomePanel";
import ImportPanel from "./ImportPanel";
import EqualizerPanel from "./EqualizerPanel";
import AuthModal from "./AuthModal";
import TopBar from "./TopBar";
import Toast from "./Toast";

function preloadImage(src: string) {
  return new Promise<void>((res) => {
    if (!src) return res();
    const img = new Image();
    img.onload = img.onerror = () => res();
    img.src = src;
    setTimeout(res, 5000);
  });
}

export default function App() {
  const [progress, setProgress] = useState(0);
  const [intro, setIntro] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const panel = useStore((s) => s.panel);
  const sourceMenu = useStore((s) => s.sourceMenu);
  const profileOpen = useStore((s) => s.profileOpen);
  const playing = useStore((s) => s.playing);
  useKeyboardInset();
  const current = useStore((s) => s.current);

  // ---------- real loading, reported to the preloader ----------
  useEffect(() => {
    const parts = { data: 0, yt: 0, imgs: 0, fonts: 0 };
    const upd = () => setProgress(parts.data * 0.35 + parts.yt * 0.25 + parts.imgs * 0.32 + parts.fonts * 0.08);

    (async () => {
      const dataP = (async () => {
        try {
          const res = await fetch("/api/bootstrap");
          if (!res.ok) throw new Error(`bootstrap ${res.status}`);
          const j = await res.json();
          useStore.getState().setBoot(j);
          parts.data = 1;
          upd();
          if (j.user) useStore.getState().refreshLikes();
          const imgs: string[] = [
            ...(j.artists as { image: string }[]).slice(0, 16).map((a) => a.image),
            ...(j.tracks as { cover: string }[]).slice(0, 14).map((t) => t.cover),
          ];
          let n = 0;
          await Promise.all(
            imgs.map((src) =>
              preloadImage(src).then(() => {
                n++;
                parts.imgs = n / imgs.length;
                upd();
              }),
            ),
          );
        } catch (e) {
          // app still opens, but the person should see why the catalog is empty instead of a silent blank screen
          console.error("[bootstrap] failed", e);
          setTimeout(() => useStore.getState().showToast("Не удалось загрузить каталог — проверьте подключение к базе данных"), 1200);
        }
        parts.data = 1;
        parts.imgs = 1;
        upd();
      })();
      const ytP = loadYouTubeAPI().then(() => {
        parts.yt = 1;
        upd();
      });
      const fontP = (document.fonts?.ready ?? Promise.resolve()).then(() => {
        parts.fonts = 1;
        upd();
      });
      await Promise.all([dataP, ytP, fontP]);
      setProgress(1);
    })();

    const safety = setTimeout(() => setProgress(1), 15000);
    return () => clearTimeout(safety);
  }, []);

  // ---------- cinematic reveal after the curtain opens ----------
  const reveal = useCallback(() => {
    const q = (s: string) => (root.current?.querySelector(s) ?? document.body) as Element;
    root.current?.classList.remove("pre-intro");
    gsap.set("[data-intro]", { opacity: 0 });
    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
    tl.fromTo(q("#clock"), { y: -80, opacity: 0, filter: "blur(18px)", scale: 1.08 }, { y: 0, opacity: 1, filter: "blur(0px)", scale: 1, duration: 1.5 }, 0.1)
      .fromTo(q("#top"), { y: -40, opacity: 0 }, { y: 0, opacity: 1, duration: 1 }, 0.3)
      .fromTo(q("#queue"), { x: -90, opacity: 0 }, { x: 0, opacity: 1, duration: 1.2 }, 0.35)
      .fromTo(q("#bar"), { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0.25)
      .fromTo(q("#bar > div"), { y: 120, scale: 0.92 }, { y: 0, scale: 1, duration: 1.3 }, 0.25)
      .to("[data-intro]:not(#clock):not(#top):not(#queue):not(#bar)", { opacity: 1, duration: 1.4, ease: "power2.out" }, 0)
      .fromTo(".floor-glow", { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.8 }, 0.1);
  }, []);

  const onDone = useCallback(() => {
    setIntro(false);
    const st = useStore.getState();
    // don't yank the home panel over the profile if it was opened during the intro
    setTimeout(() => {
      if (!useStore.getState().profileOpen) useStore.getState().openHome();
    }, 700);
    if (!st.user && !sessionStorage.getItem("aura_auth_seen")) {
      sessionStorage.setItem("aura_auth_seen", "1");
      setTimeout(() => {
        if (!useStore.getState().user) useStore.setState({ authOpen: true });
      }, 2200);
    }
  }, []);

  // ---------- shortcuts, title, media keys ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
      const st = useStore.getState();
      if (e.key === "Escape") {
        if (st.authOpen) useStore.setState({ authOpen: false });
        else if (st.profileOpen) useStore.setState({ profileOpen: false });
        else if (st.sourceMenu) useStore.setState({ sourceMenu: false });
        else if (st.lyricsOpen) st.setLyrics(false);
        else useStore.setState({ panel: null });
        return;
      }
      if ((e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) && !typing) {
        e.preventDefault();
        useStore.setState({ panel: "search", sourceMenu: false });
      } else if (e.code === "Space" && !typing) {
        e.preventDefault();
        st.toggle();
      } else if (e.key === "ArrowRight" && !typing && e.shiftKey) st.next(false);
      else if (e.key === "ArrowLeft" && !typing && e.shiftKey) st.prev();
    };
    window.addEventListener("keydown", onKey);
    // lock screen / notification / headset controls
    if ("mediaSession" in navigator) {
      const ms = navigator.mediaSession;
      const st = () => useStore.getState();
      const on = (action: MediaSessionAction, fn: (d: MediaSessionActionDetails) => void) => {
        try {
          ms.setActionHandler(action, fn);
        } catch {}
      };
      on("play", () => st().toggle());
      on("pause", () => st().toggle());
      on("nexttrack", () => st().next(false));
      on("previoustrack", () => st().prev());
      on("seekbackward", () => st().seek(Math.max(0, st().time - 10)));
      on("seekforward", () => st().seek(Math.min(st().duration || 1e9, st().time + 10)));
      on("seekto", (d) => typeof d.seekTime === "number" && st().seek(d.seekTime));
      on("stop", () => {
        ytCtl.pause();
        keepAlive(false);
        useStore.setState({ playing: false });
      });
    }
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // subtitles column was left open last time
  useEffect(() => {
    try {
      if (localStorage.getItem("aura_lyrics") === "1") useStore.setState({ lyricsOpen: true });
    } catch {}
  }, []);

  // background audio session + OS playback state
  useEffect(() => mountKeepAlive(), []);
  useEffect(() => {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }, [playing]);

  // iOS suspends a page the moment the screen locks, which stops the YouTube video — so on
  // iPhone / iPad the screen is kept awake while music plays. Android keeps playing in the
  // background on its own and needs no lock.
  useEffect(() => {
    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
    if (!isIOS || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let dead = false;
    const sync = () => {
      const want = useStore.getState().playing && document.visibilityState === "visible";
      if (want && !lock) {
        navigator.wakeLock
          .request("screen")
          .then((l) => {
            if (dead) l.release().catch(() => {});
            else lock = l;
          })
          .catch(() => {});
      } else if (!want && lock) {
        lock.release().catch(() => {});
        lock = null;
      }
    };
    sync();
    const unsub = useStore.subscribe(sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      dead = true;
      unsub();
      document.removeEventListener("visibilitychange", sync);
      lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    document.title = current ? `${current.title} — ${current.artist}` : "AURA — медиаплеер";
  }, [current]);

  // stage switches from the round glass buttons: clear the desk / turn the edge light off
  const clearDesk = useUi((u) => u.clear);
  const edgeLight = useUi((u) => u.light);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("desk-clear", clearDesk);
    root.classList.toggle("no-light", !edgeLight);
    root.classList.toggle("has-track", !!current);
  }, [clearDesk, edgeLight, current]);

  return (
    <div ref={root} className="pre-intro">
      <Stage />
      <TopBar />
      <Clock />
      <CoverFlow />
      <DockButtons />
      <QueuePanel />

      {(panel || sourceMenu || profileOpen) && <div className="fixed inset-0 z-[28]" onClick={() => useStore.setState({ panel: null, sourceMenu: false, profileOpen: false })} />}
      <HomePanel />
      <SearchPanel />
      <ImportPanel />
      <EqualizerPanel />
      <SourceMenu />
      <ProfilePanel />
      <LyricsPanel />
      <ScHost />
      <PlayerBar />
      <AuthModal />
      <Toast />

      <BackgroundAudio />
      <AppIcon />

      {intro && <Preloader progress={progress} onReveal={reveal} onDone={onDone} />}
    </div>
  );
}
