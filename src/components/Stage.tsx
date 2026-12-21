"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { createPlayer, loadYouTubeAPI, ytCtl } from "@/lib/ytplayer";
import { accentFromCover } from "@/lib/color";
import BeatNotes from "./BeatNotes";
import StageBorder from "./StageBorder";

/** Full-bleed living background: the music video of the current track + glow edges. */
export default function Stage() {
  const hostWrap = useRef<HTMLDivElement>(null);
  const videoLayer = useRef<HTMLDivElement>(null);
  const ambient = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const current = useStore((s) => s.current);
  const coverOnly = useStore((s) => s.coverOnly);
  const playing = useStore((s) => s.playing);
  const buffering = useStore((s) => s.buffering);
  const [ytReady, setYtReady] = useState(false);

  // create the YouTube player once
  useEffect(() => {
    let cancelled = false;
    loadYouTubeAPI().then(() => {
      if (cancelled || !hostWrap.current) return;
      const host = document.createElement("div");
      hostWrap.current.appendChild(host);
      createPlayer(host, {
        onReady: () => setYtReady(true),
        onState: (s) => useStore.getState().onPlayerState(s),
        onError: () => useStore.getState().onPlayerError(),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // progress polling
  useEffect(() => {
    if (!ytReady) return;
    let tick = 0;
    const id = setInterval(() => {
      const st = useStore.getState();
      if (!st.current) return;
      if (st.bg) return; // the background audio stream drives time / duration (lib/bgaudio.tsx)
      const t = ytCtl.time();
      const d = ytCtl.duration();
      if (st.playing) useStore.setState({ time: t, ...(d > 5 ? { duration: d } : {}) });
      // lock-screen / notification progress — once a second is plenty
      const dur = st.duration;
      if (++tick % 4 === 0 && dur > 0 && navigator.mediaSession?.setPositionState) {
        try {
          navigator.mediaSession.setPositionState({ duration: dur, playbackRate: 1, position: Math.min(Math.max(0, st.time), dur) });
        } catch {}
      }
    }, 250);
    return () => clearInterval(id);
  }, [ytReady]);

  // accent colours follow the track: dominant hue of the cover + a companion hue (multi-colour glow)
  useEffect(() => {
    let alive = true;
    const root = document.documentElement;
    const tween = (name: string, target: number) => {
      const cur = Number(getComputedStyle(root).getPropertyValue(name)) || 330;
      let t = target;
      if (t - cur > 180) t -= 360; // shortest way around the colour wheel
      if (cur - t > 180) t += 360;
      gsap.to(root, { [name]: t, duration: 1.6, ease: "power2.inOut" });
    };
    if (!current) {
      tween("--h", 330);
      tween("--h2", 20);
      return;
    }
    accentFromCover(current.cover, current.artist + current.title).then((a) => {
      if (!alive) return;
      tween("--h", a.h);
      tween("--h2", a.h2);
    });
    return () => {
      alive = false;
    };
  }, [current]);

  // video layer fades in when real playback begins (never in cover mode — audio + artwork instead)
  useEffect(() => {
    const el = videoLayer.current;
    if (!el) return;
    const show = !!current && playing && !buffering && !coverOnly;
    gsap.to(el, { opacity: show ? 1 : current ? 0.0 : 0, duration: show ? 1.6 : 0.5, ease: "power2.out" });
    if (current && !show && !playing && !buffering && !coverOnly) gsap.to(el, { opacity: 0.55, duration: 0.6 });
  }, [current, playing, buffering, coverOnly]);

  // a clip that never starts (deleted / embed-blocked without an error event) counts as unavailable too
  useEffect(() => {
    if (!current || !buffering) return;
    const ytId = current.ytId;
    const id = setTimeout(() => {
      const st = useStore.getState();
      if (st.current?.ytId === ytId && st.buffering && st.playing && !st.bg) st.onPlayerError();
    }, 12000);
    return () => clearTimeout(id);
  }, [current, buffering]);

  // the beat itself (glow pulse + jumping notes, locked to playback time and the
  // track's real BPM) lives in <BeatNotes/> below

  // ambient blobs + glow breathing
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(".amb").forEach((b, i) => {
        gsap.to(b, {
          x: () => gsap.utils.random(-220, 220),
          y: () => gsap.utils.random(-160, 160),
          scale: () => gsap.utils.random(0.8, 1.5),
          duration: 7 + i * 2,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
    }, ambient);
    return () => ctx.revert();
  }, []);

  return (
    <>
      <div ref={ambient} className="fixed inset-0 z-0 overflow-hidden bg-[#05040a]" data-intro>
        <div className="amb absolute -left-[10%] top-[5%] h-[60vmax] w-[60vmax] rounded-full opacity-60 blur-[120px]" style={{ background: "radial-gradient(circle,hsl(var(--h) 95% 55%),transparent 62%)" }} />
        <div className="amb absolute -right-[10%] top-[30%] h-[55vmax] w-[55vmax] rounded-full opacity-50 blur-[120px]" style={{ background: "radial-gradient(circle,hsl(var(--h2) 95% 52%),transparent 62%)" }} />
        <div className="amb absolute bottom-[-20%] left-[25%] h-[50vmax] w-[50vmax] rounded-full opacity-40 blur-[120px]" style={{ background: "radial-gradient(circle,hsl(calc(var(--h2) + 40) 95% 50%),transparent 62%)" }} />
        {current?.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={current.ytId} src={current.cover} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-3xl" />
        )}
      </div>

      <div ref={videoLayer} className="pointer-events-none fixed inset-0 z-[1] overflow-hidden opacity-0">
        <div
          ref={hostWrap}
          className="absolute left-1/2 top-1/2 [&>iframe]:h-full [&>iframe]:w-full"
          style={{ width: "max(100vw, 177.78vh)", height: "max(100vh, 56.25vw)", transform: "translate(-50%,-50%) scale(1.14)" }}
        />
      </div>

      <div className="vignette" />
      <div className="floor-glow" />
      <div ref={glowRef} className="edge-glow" />
      <StageBorder />
      <BeatNotes />
    </>
  );
}
