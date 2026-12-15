"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { createPlayer, loadYouTubeAPI, ytCtl } from "@/lib/ytplayer";
import { accentFromCover } from "@/lib/color";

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
    const id = setInterval(() => {
      const st = useStore.getState();
      if (!st.current) return;
      const t = ytCtl.time();
      const d = ytCtl.duration();
      if (st.playing) useStore.setState({ time: t, ...(d > 5 ? { duration: d } : {}) });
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
      if (st.current?.ytId === ytId && st.buffering && st.playing) st.onPlayerError();
    }, 12000);
    return () => clearTimeout(id);
  }, [current, buffering]);

  // beat pulse: the edge glow "knocks" to a steady tempo derived from the track
  // (YouTube audio is cross-origin, so no real analyser — tempo is stable per track instead)
  useEffect(() => {
    const root = document.documentElement;
    const el = glowRef.current;
    if (!playing || !current) {
      gsap.to(root, { "--beat": 0, duration: 0.4, overwrite: "auto" } as gsap.TweenVars);
      if (el) gsap.to(el, { opacity: 0.55, duration: 0.4 });
      return;
    }
    let h = 2166136261;
    for (let i = 0; i < current.ytId.length; i++) {
      h ^= current.ytId.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const bpm = 118 + ((h >>> 0) % 36); // 118–153 BPM, typical for this catalogue
    const beat = 60 / bpm;
    const tl = gsap.timeline({ repeat: -1 });
    tl.set(root, { "--beat": 1 } as gsap.TweenVars)
      .fromTo(el, { opacity: 1 }, { opacity: 0.5, duration: beat * 0.92, ease: "power2.out" }, 0)
      .to(root, { "--beat": 0, duration: beat * 0.92, ease: "power2.out" }, 0)
      .to({}, { duration: beat * 0.08 }); // hold at zero so one loop == exactly one beat
    return () => {
      tl.kill();
      gsap.set(root, { "--beat": 0 } as gsap.TweenVars);
    };
  }, [playing, current]);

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
        {current && (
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
    </>
  );
}
