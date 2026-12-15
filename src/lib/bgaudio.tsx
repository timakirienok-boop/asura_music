"use client";
import { useEffect } from "react";
import { useStore } from "./store";
import { ytCtl } from "./ytplayer";
import { bgDuration, bgEnded, bgPause, bgPaused, bgPlay, bgTime, keepAlive, mountKeepAlive, onBgEnded, onBgError } from "./keepalive";

type T = { ytId: string; artist: string; title: string; duration: number };

const canPlayHls = () => !!document.createElement("audio").canPlayType("application/vnd.apple.mpegurl");

/**
 * Hybrid player: on screen the YouTube clip plays as usual; when the page is hidden (app
 * minimised / screen locked) phones stop that video, so the sound is handed over to a plain
 * <audio> stream (found by /api/audio) and keeps playing in the background. Coming back, the
 * clip resumes from the same position. If no stream is found, nothing changes.
 */
export default function BackgroundAudio() {
  useEffect(() => {
    const unmount = mountKeepAlive();
    const st = () => useStore.getState();
    let bg = false; // the <audio> element is carrying the music
    let bgYt = "";
    let starting = false;
    let url: { ytId: string; url: string; at: number } | null = null;
    let wasPlaying = false;
    let lastT = -1; // last position heard from the stream
    let lastAt = 0;
    let errYt = "";
    let errCount = 0;
    let noStream: string | null = null; // track the listener had to leave without background audio
    let tickN = 0;
    let syncTimer: ReturnType<typeof setTimeout> | undefined;

    async function resolve(t: T, force = false) {
      if (!force && url && url.ytId === t.ytId && Date.now() - url.at < 120_000) return url.url || null;
      try {
        const qs = new URLSearchParams({ ytId: t.ytId, artist: t.artist, title: t.title, duration: String(t.duration || 0) });
        const r = await fetch(`/api/audio?${qs}`);
        const j = r.ok ? await r.json() : null;
        let u = typeof j?.url === "string" ? j.url : "";
        if (u && j?.format === "hls" && !canPlayHls()) u = "";
        url = { ytId: t.ytId, url: u, at: Date.now() };
        return u || null;
      } catch {
        return null;
      }
    }

    async function startBg(t: T, pos: number) {
      if (starting) return;
      starting = true;
      try {
        if (!bg) ytCtl.pause(); // one sound source at a time
        const u = await resolve(t);
        const s = st();
        if (!u || !document.hidden || !s.playing || s.current?.ytId !== t.ytId) {
          if (!u) noStream = t.ytId;
          return;
        }
        if (!(await bgPlay(u, pos))) return;
        bg = true;
        bgYt = t.ytId;
        errCount = 0;
        useStore.setState({ bg: true, buffering: false });
      } finally {
        starting = false;
      }
    }

    function stopBg(resume: boolean) {
      const pos = bgPause();
      bg = false;
      bgYt = "";
      useStore.setState({ bg: false });
      const s = st();
      if (resume && s.current && s.playing) {
        const d = ytCtl.duration();
        ytCtl.seek(d > 5 ? Math.max(0, Math.min(pos, d - 1)) : pos);
        ytCtl.play();
        keepAlive(true);
        useStore.setState({ buffering: true });
        watch();
      }
    }

    /** The stream link died or the stream stalled: ask for a fresh link and continue from the same place. */
    function recover() {
      if (!bg || starting) return;
      const pos = bgTime() || Math.max(0, lastT); // a dead source reports 0 — fall back to the last heard position
      const t = st().current;
      if (t && errYt !== t.ytId) {
        errYt = t.ytId;
        errCount = 0;
      }
      if (!t || ++errCount > 2) {
        stopBg(false);
        useStore.setState({ playing: false });
        return;
      }
      url = null;
      bg = false;
      bgYt = "";
      useStore.setState({ bg: false });
      if (document.hidden && st().playing) startBg(t, pos);
    }

    /** The clip was resumed without a tap — if the browser refuses, show it as paused. */
    function watch() {
      setTimeout(() => {
        const s = st();
        if (s.playing && !s.bg && !document.hidden && s.playerState !== 1 && s.playerState !== 3) useStore.setState({ playing: false, buffering: false });
      }, 4000);
    }

    /** wait: ms to wait before deciding (default: a moment when hidden, none when visible). */
    function sync(wait?: number) {
      clearTimeout(syncTimer);
      const hidden = document.hidden;
      const tRef = ytCtl.time();
      syncTimer = setTimeout(() => {
        if (hidden !== document.hidden) return; // visibility flipped meanwhile — that event runs its own sync
        const s = st();
        if (document.hidden) {
          if (!s.playing || !s.current) {
            if (bg) stopBg(false);
            return;
          }
          if (starting || (bg && s.current.ytId === bgYt)) return;
          // some browsers (Android) let the clip keep playing in the background — then leave it alone
          if (!bg && s.playerState === 1 && ytCtl.time() - tRef > 0.3) return;
          // a new track starts from its beginning; otherwise continue from where the sound is now
          startBg(s.current, s.time || ytCtl.time());
        } else {
          if (bg) stopBg(true);
          else if (wasPlaying && s.current) {
            ytCtl.play();
            if (!s.playing) useStore.setState({ playing: true, buffering: true });
            watch();
          }
          if (noStream) {
            if (noStream === s.current?.ytId) s.showToast("У этого трека нет фоновой версии — музыка играет, пока приложение открыто");
            noStream = null;
          }
          wasPlaying = false;
        }
      }, wait ?? (hidden ? 600 : 0));
    }

    const onVis = () => {
      if (document.hidden) wasPlaying = st().playing;
      sync();
    };
    document.addEventListener("visibilitychange", onVis);

    const unsub = useStore.subscribe((s, prev) => {
      // paused from the lock screen while hidden → do not resume the clip on return
      if (document.hidden && prev.playing && !s.playing) wasPlaying = false;
      // have the stream ready before the app is minimised
      if (s.current?.ytId !== prev.current?.ytId && s.current && s.playing && !document.hidden) resolve(s.current);
      const changed = s.current?.ytId !== prev.current?.ytId;
      if (s.bg !== prev.bg || s.playing !== prev.playing || changed) sync(changed ? 120 : undefined);
    });

    // progress while the audio carries the music (lock screen, Media Session)
    const tick = setInterval(() => {
      if (!bg || starting || st().current?.ytId !== bgYt) return; // not while a new track waits for its stream
      if (bgPaused() && !bgEnded()) {
        // the system interrupted the sound (call, Siri, another app took the audio) → show it as paused
        stopBg(false);
        useStore.setState({ playing: false });
        return;
      }
      const t = bgTime();
      const now = Date.now();
      if (Math.abs(t - lastT) > 0.05) {
        lastT = t;
        lastAt = now;
      } else if (now - lastAt > 8000 && !bgEnded()) {
        lastAt = now;
        recover(); // the stream stalled (expired link, lost network) → fresh link, same place
        return;
      }
      const d = bgDuration();
      useStore.setState({ time: t, ...(d > 5 ? { duration: d } : {}) });
      // lock-screen progress — once a second is plenty
      if (++tickN % 4 === 0 && d > 0 && navigator.mediaSession?.setPositionState) {
        try {
          navigator.mediaSession.setPositionState({ duration: d, playbackRate: 1, position: Math.min(Math.max(0, t), d) });
        } catch {}
      }
    }, 250);

    // stream links expire — keep a fresh one for the current track
    const refresh = setInterval(() => {
      const s = st();
      if (s.playing && s.current && !document.hidden) resolve(s.current, true);
    }, 100_000);

    onBgEnded(() => {
      if (!bg) return;
      const s = st();
      if (s.repeat === "one" && url?.url) bgPlay(url.url, 0);
      else s.next(true);
    });
    onBgError(recover);

    return () => {
      clearTimeout(syncTimer);
      clearInterval(tick);
      clearInterval(refresh);
      unsub();
      document.removeEventListener("visibilitychange", onVis);
      onBgEnded(() => {});
      onBgError(() => {});
      unmount();
    };
  }, []);

  return null;
}
