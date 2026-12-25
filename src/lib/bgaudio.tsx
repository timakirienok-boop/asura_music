"use client";
import { useEffect } from "react";
import { useStore } from "./store";
import { onScEnded, onScError, scDuration, scPlay, scStop, scTime } from "./scwidget";
import { ytCtl } from "./ytplayer";
import {
  anchorPause,
  bgDuration,
  bgEnded,
  bgPause,
  bgPaused,
  bgPlay,
  bgPreload,
  bgTime,
  keepAlive,
  mountKeepAlive,
  onBgEnded,
  onBgError,
  requestBackgroundAudio,
} from "./keepalive";

type T = { ytId: string; artist: string; title: string; duration: number; scId?: string };
type Fail = "no-stream" | "blocked" | null;

const canPlayHls = () => !!document.createElement("audio").canPlayType("application/vnd.apple.mpegurl");
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

/**
 * Hybrid player: on screen the YouTube clip plays as usual; when the page is hidden (app
 * minimised / screen locked) phones stop that video, so the sound is handed over to a plain
 * <audio> stream (found by /api/audio, preloaded while the clip plays) and keeps playing in the
 * background. Coming back, the clip resumes from the same position. If no stream is found,
 * nothing changes.
 */
export default function BackgroundAudio() {
  useEffect(() => {
    const unmount = mountKeepAlive();
    requestBackgroundAudio();
    const st = () => useStore.getState();
    let bg = false; // the stream is carrying the music
    let bgYt = "";
    let starting = false;
    let url: { ytId: string; url: string; at: number; eq: boolean } | null = null;
    let wasPlaying = false;
    let lastT = -1; // last position heard from the stream
    let lastAt = 0;
    let errYt = "";
    let errCount = 0;
    let fail: Fail = null; // why the hand-over did not happen (reported when the listener is back)
    let bgStartT = 0; // where the stream started, to confirm that it really plays
    let progressed = false;
    let attempted = false; // the hand-over code really ran while hidden (false = the page was frozen)
    let tickN = 0;
    let syncTimer: ReturnType<typeof setTimeout> | undefined;

    async function resolve(t: T, force = false) {
      const eq = st().eqProcessing;
      if (!force && url && url.ytId === t.ytId && url.eq === eq && Date.now() - url.at < 120_000) return url.url || null;
      try {
        const qs = new URLSearchParams({ ytId: t.ytId, artist: t.artist, title: t.title, duration: String(t.duration || 0) });
        if (t.scId) qs.set("scId", t.scId);
        if (eq) qs.set("eq", "1");
        const r = await fetch(`/api/audio?${qs}`);
        const j = r.ok ? await r.json() : null;
        let u = typeof j?.url === "string" ? j.url : "";
        // EQ uses hls.js when native HLS is unavailable; ordinary background
        // playback keeps the original native-HLS capability check.
        if (u && j?.format === "hls" && !eq && !canPlayHls()) u = "";
        url = { ytId: t.ytId, url: u, at: Date.now(), eq };
        // Never replace an already active plain stream while refreshing its URL.
        if (u && !document.hidden && !st().streamMode && !st().bg) bgPreload(u);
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
        if (!document.hidden || !s.playing || s.current?.ytId !== t.ytId) return;
        if (!u) {
          fail = "no-stream";
          note("У этого трека нет свободной аудиоверсии — в фоне он не играет");
          return;
        }
        if (!(await bgPlay(u, pos))) {
          fail = "blocked";
          note("Браузер не разрешил запустить звук в фоне");
          return;
        }
        anchorPause(); // the stream is playing now, the silent anchor is no longer needed
        bg = true;
        bgYt = t.ytId;
        bgStartT = pos;
        progressed = false;
        errCount = 0;
        fail = null;
        useStore.setState({ bg: true, buffering: false });
        ytCtl.pause(); // the stream is now the only sound source
      } finally {
        starting = false;
      }
    }

    /**
     * iPhone / iPad: the system pauses the clip the moment the page is hidden, so the stream is
     * started right here, in the same tick as the event. A timer would not survive: the page may
     * already be frozen by the time it fires.
     */
    function handoverNow() {
      const s = st();
      if (!s.playing || !s.current || bg || s.streamMode || starting) return false;
      const t = s.current;
      const u = url && url.ytId === t.ytId && url.eq === s.eqProcessing && url.url && Date.now() - url.at < 120_000 ? url.url : null;
      if (!u) return false; // not looked up yet → the regular path (timer) tries
      const pos = s.time || ytCtl.time();
      ytCtl.pause();
      bgPlay(u, pos).then((ok) => {
        if (!ok) {
          fail = "blocked";
          note("Браузер не разрешил запустить звук в фоне");
          return;
        }
        if (st().current?.ytId !== t.ytId) return; // the listener switched tracks meanwhile
        anchorPause();
        bg = true;
        bgYt = t.ytId;
        bgStartT = pos;
        progressed = false;
        errCount = 0;
        fail = null;
        useStore.setState({ bg: true, buffering: false });
        ytCtl.pause(); // the stream is now the only sound source
      });
      return true;
    }

    function stopBg(resume: boolean) {
      const pos = bgPause();
      bg = false;
      bgYt = "";
      useStore.setState({ bg: false });
      const s = st();
      if (resume && s.current && s.playing) {
        keepAlive(true);
        const d = ytCtl.duration();
        ytCtl.seek(d > 5 ? Math.max(0, Math.min(pos, d - 1)) : pos);
        ytCtl.play();
        useStore.setState({ buffering: true });
        watch();
      }
    }

    function note(text: string) {
      if (st().bgNote !== text) useStore.setState({ bgNote: text });
    }

    /** The stream link died or the stream stalled: ask for a fresh link and continue from the same place. */
    function recover() {
      const s = st();
      if (starting || !(bg || s.streamMode)) return;
      const pos = bgTime() || Math.max(0, lastT); // a dead source reports 0 — fall back to the last heard position
      const t = s.current;
      if (t && errYt !== t.ytId) {
        errYt = t.ytId;
        errCount = 0;
      }
      if (!t || ++errCount > 2) {
        if (bg) stopBg(false);
        else bgPause();
        useStore.setState({ playing: false });
        return;
      }
      url = null;
      if (bg) {
        bg = false;
        bgYt = "";
        useStore.setState({ bg: false });
        if (document.hidden && st().playing) startBg(t, pos);
        return;
      }
      // stream mode (no clip for this track): fresh link, same place
      (async () => {
        const u = await resolve(t);
        const now = st();
        if (now.current?.ytId !== t.ytId || !now.streamMode) return;
        if (u && (await bgPlay(u, pos))) useStore.setState({ streamUrl: u, playing: true });
        else {
          bgPause();
          useStore.setState({ playing: false });
        }
      })();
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
        if (s.streamMode) {
          wasPlaying = false; // the stream is already the sound source — nothing to hand over
          return;
        }
        if (document.hidden) {
          attempted = true;
          if (!s.playing || !s.current) {
            if (bg) stopBg(false);
            return;
          }
          if (starting || (bg && s.current.ytId === bgYt)) return;
          // some browsers (Android) let the clip keep playing in the background — then leave it alone
          if (!bg && s.playerState === 1 && ytCtl.time() - tRef > 0.3) {
            note("Фон работает: браузер продолжил играть клип");
            return;
          }
          // a new track starts from its beginning; otherwise continue from where the sound is now
          startBg(s.current, s.time || ytCtl.time());
        } else {
          if (bg) stopBg(true);
          else if (wasPlaying && s.current) {
            if (!attempted) note("Страница была заморожена браузером — звук в фоне не успел включиться");
            ytCtl.play();
            if (!s.playing) useStore.setState({ playing: true, buffering: true });
            watch();
          }
          if (fail === "no-stream") s.showToast("У этого трека нет фоновой версии — музыка играет, пока приложение открыто");
          else if (fail === "blocked") s.showToast("Не удалось запустить звук в фоне — попробуйте свернуть приложение ещё раз");
          fail = null;
          wasPlaying = false;
        }
      }, wait ?? (hidden ? 600 : 0));
    }

    const onVis = () => {
      if (document.hidden) {
        const s = st();
        wasPlaying = s.playing;
        if (s.streamMode && s.playing) {
          // no clip for this track: the stream simply keeps playing — confirm it from its progress
          bgStartT = bgTime();
          progressed = false;
          return;
        }
        attempted = true;
        if (isIOS() && handoverNow()) return;
        attempted = false; // the hand-over runs from a timer — if the page freezes first, we say so
      }
      sync();
    };
    document.addEventListener("visibilitychange", onVis);

    const unsub = useStore.subscribe((s, prev) => {
      // paused from the lock screen while hidden → do not resume the clip on return
      if (document.hidden && prev.playing && !s.playing) wasPlaying = false;
      // have the stream ready before the app is minimised
      if (s.current?.ytId !== prev.current?.ytId && s.current && s.playing && !document.hidden) resolve(s.current);
      if (s.eqProcessing !== prev.eqProcessing && s.current) resolve(s.current, true);
      // An explicit plain-stream hand-over ends the old background hand-over state.
      if (s.streamMode && s.streamKind === "audio" && prev.bg && !s.bg) {
        bg = false;
        bgYt = "";
      }
      const changed = s.current?.ytId !== prev.current?.ytId;
      if (s.bg !== prev.bg || s.playing !== prev.playing || changed) sync(changed ? 120 : undefined);
    });

    // progress while the stream carries the music (lock screen, Media Session)
    const tick = setInterval(() => {
      const s = st();
      // One sound source at a time: a clip that (re)started while a stream plays is silenced here.
      if ((bg || s.streamMode) && s.playerState === 1) ytCtl.pause();
      if (!(bg || s.streamMode) || starting) return;
      if (s.streamMode && s.streamKind === "sc") {
        // the official SoundCloud embed: only its progress is mirrored (its own events report end / errors)
        const d = scDuration();
        useStore.setState({ time: scTime(), ...(d > 5 ? { duration: d } : {}) });
        return;
      }
      if (bg && s.current?.ytId !== bgYt) return; // not while a new track waits for its stream
      if (bgPaused() && !bgEnded()) {
        // the system interrupted the sound (call, Siri, another app took the audio) → show it as paused
        if (bg) stopBg(false);
        else bgPause();
        keepAlive(false);
        useStore.setState({ playing: false });
        return;
      }
      const t = bgTime();
      const now = Date.now();
      if (Math.abs(t - lastT) > 0.05) {
        lastT = t;
        lastAt = now;
        // the stream really plays (not just "started"): only now say so
        if ((bg || s.streamMode) && !progressed && t - bgStartT > 1) {
          progressed = true;
          note("Фон работает: играет аудиоверсия из SoundCloud");
        }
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

    // stream links expire — keep a fresh one loaded for the current track
    const refresh = setInterval(() => {
      const s = st();
      if (s.playing && s.current && !document.hidden) resolve(s.current, true);
    }, 100_000);

    onBgEnded(() => {
      const s = st();
      if (!bg && !s.streamMode) return;
      const repeatUrl = s.streamMode && s.streamUrl ? s.streamUrl : url?.url || s.streamUrl;
      if (s.repeat === "one" && repeatUrl) bgPlay(repeatUrl, 0);
      else s.next(true);
    });
    onBgError(recover);
    onScEnded(() => {
      const s = st();
      if (!s.streamMode || s.streamKind !== "sc") return;
      if (s.repeat === "one" && s.streamUrl) scPlay(s.streamUrl, 0);
      else s.next(true);
    });
    onScError(() => {
      const s = st();
      if (!s.streamMode || s.streamKind !== "sc") return;
      scStop();
      useStore.setState({ streamMode: false, streamUrl: null, playing: true });
      useStore.getState().onPlayerError(); // nothing left for this track → next
    });

    return () => {
      clearTimeout(syncTimer);
      clearInterval(tick);
      clearInterval(refresh);
      unsub();
      document.removeEventListener("visibilitychange", onVis);
      onBgEnded(() => {});
      onBgError(() => {});
      onScEnded(() => {});
      onScError(() => {});
      unmount();
    };
  }, []);

  return null;
}
