"use client";
import { create } from "zustand";
import { ytCtl } from "./ytplayer";
import { anchorPause, bgBless, bgPause, bgPlay, bgSeek, bgVolume, canPlayHls, keepAlive } from "./keepalive";
import { scPause, scPlay, scSeek, scSetVolume, scStop } from "./scwidget";
import { makeWave } from "./wave";
import { disableAudioProcessing } from "./equalizer";
import type { Artist, Playlist, Track, User } from "./types";

export type Repeat = "off" | "all" | "one";
export type Panel = null | "home" | "search" | "import" | "equalizer";
export type HomeView =
  | { kind: "browse" }
  | { kind: "artist"; slug: string }
  | { kind: "likes" }
  | { kind: "playlists" }
  | { kind: "wave" }
  | { kind: "playlist"; id: number };

type State = {
  catalog: Track[];
  artists: Artist[];
  user: User | null;
  liked: Record<string, true>;
  playlists: Playlist[];
  likedTracks: Track[];

  queue: Track[];
  index: number;
  current: Track | null;
  /** true = no (working) clip for the current track: play the audio and show the cover instead of video */
  coverOnly: boolean;
  /** true = the page is hidden and the <audio> stream carries the music (hybrid player, see lib/bgaudio.tsx) */
  bg: boolean;
  /** true = no playable clip for this track: an audio source plays with the cover shown */
  streamMode: boolean;
  /** which source plays in stream mode: our <audio> element or the official SoundCloud embed */
  streamKind: "audio" | "sc";
  streamUrl: string | null;
  /** like tapped while logged out — applied right after the login */
  pendingLike: Track | null;
  /** last state reported by the YouTube player (-1 unstarted, 1 playing, 2 paused, 3 buffering, 5 cued) */
  playerState: number;
  playing: boolean;
  buffering: boolean;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: Repeat;
  /** true while the queue is a personalized, endlessly extending "My wave" feed */
  waveActive: boolean;
  /** true when the plain audio element is routed through the Web Audio EQ graph */
  eqProcessing: boolean;

  panel: Panel;
  homeView: HomeView;
  sourceMenu: boolean;
  authOpen: boolean;
  /** profile / cabinet panel */
  profileOpen: boolean;
  /** subtitles column (lyrics) */
  lyricsOpen: boolean;
  /** result of the last background hand-over, shown in the profile */
  bgNote: string | null;
  importPlatform: string;
  toast: string | null;

  setBoot: (d: { user: User | null; artists: Artist[]; tracks: Track[]; likedYt: string[]; playlists: Playlist[] }) => void;
  play: (list: Track[], i: number, keepWave?: boolean) => void;
  startWave: () => void;
  stopWave: () => void;
  next: (auto?: boolean) => void;
  prev: () => void;
  toggle: () => void;
  seek: (t: number) => void;
  setVolume: (v: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleLike: (t: Track) => Promise<void>;
  setPanel: (p: Panel) => void;
  openHome: (v?: HomeView) => void;
  setLyrics: (v: boolean) => void;
  showToast: (m: string) => void;
  onPlayerState: (s: number) => void;
  onPlayerError: () => void;
  playStream: (url: string, pos?: number) => Promise<boolean>;
  playSc: (trackUrl: string, pos?: number) => Promise<boolean>;
  refreshLikes: () => Promise<void>;
};

let errorStreak = 0;
/** true while the player skips to the next track after an error (the streak must survive that play) */
let autoSkip = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** how far the fallback chain has gone for a track: 0 = other videos, 1 = audio stream, 2 = skip */
const errorStage = new Map<string, number>();
/** other YouTube versions of the current track, tried one by one when its clip fails */
let altQueue: { ytId: string; duration: number }[] = [];

export const useStore = create<State>((set, get) => ({
  catalog: [],
  artists: [],
  user: null,
  liked: {},
  playlists: [],
  likedTracks: [],

  queue: [],
  index: -1,
  current: null,
  coverOnly: false,
  bg: false,
  streamMode: false,
  streamKind: "audio",
  streamUrl: null,
  pendingLike: null,
  playerState: -1,
  playing: false,
  buffering: false,
  time: 0,
  duration: 0,
  volume: 80,
  shuffle: false,
  repeat: "off",
  waveActive: false,
  eqProcessing: false,

  panel: null,
  homeView: { kind: "browse" },
  sourceMenu: false,
  authOpen: false,
  profileOpen: false,
  lyricsOpen: false,
  bgNote: null,
  importPlatform: "auto",
  toast: null,

  setBoot: (d) =>
    set({
      user: d.user,
      artists: d.artists,
      catalog: d.tracks,
      liked: Object.fromEntries(d.likedYt.map((y) => [y, true as const])),
      playlists: d.playlists,
    }),

  play: (list, i, keepWave = false) => {
    const t = list[i];
    if (!t) return;
    if (!autoSkip) errorStreak = 0;
    errorStage.delete(t.ytId); // a fresh manual play starts the fallback chain from the top
    altQueue = [];
    bgPause(); // a stream that carried the previous track stops here
    scStop();
    ytCtl.load(t.ytId);
    keepAlive(true); // inside the click: keeps the audio session alive in the background
    bgBless(); // …and lets the background-music element play later without a tap (iOS)
    set({ queue: list, index: i, current: t, coverOnly: !(t.hasClip ?? true), streamMode: false, streamKind: "audio", streamUrl: null, playing: true, buffering: true, time: 0, duration: t.duration, bgNote: null, waveActive: keepWave ? get().waveActive : false });
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: t.album,
        artwork: t.cover ? [{ src: t.cover, sizes: "500x500" }] : [],
      });
    }
  },

  startWave: () => {
    const s = get();
    if (!s.catalog.length) {
      s.showToast("Каталог пуст — добавьте музыку и попробуйте снова");
      return;
    }
    const liked = s.likedTracks.length ? s.likedTracks : s.catalog.filter((t) => s.liked[t.ytId]);
    const list = makeWave(s.catalog, liked, s.current, s.artists, 36);
    if (!list.length) return;
    s.play(list, 0);
    set({ waveActive: true, shuffle: false });
    s.showToast("Моя волна запущена — рекомендации подобраны под ваши лайки");
  },

  stopWave: () => {
    set({ waveActive: false });
    get().showToast("Волна остановлена — текущий трек продолжает играть");
  },

  next: (auto) => {
    const { queue, index, repeat, shuffle, waveActive } = get();
    if (!queue.length) return;
    if (auto && repeat === "one") {
      if (get().streamMode || get().bg) get().seek(0);
      else {
        ytCtl.seek(0);
        ytCtl.play();
      }
      return;
    }

    let activeQueue = queue;
    // Yandex-style wave: add another personalized batch before the listener reaches the end.
    if (waveActive && auto && index >= queue.length - 4) {
      const existing = new Set(queue.map((t) => t.ytId));
      const currentState = get();
      const liked = currentState.likedTracks.length ? currentState.likedTracks : currentState.catalog.filter((t) => currentState.liked[t.ytId]);
      const extra = makeWave(currentState.catalog, liked, currentState.current, currentState.artists, 36).filter((t) => !existing.has(t.ytId));
      if (extra.length) {
        activeQueue = [...queue, ...extra];
        set({ queue: activeQueue });
      }
    }

    let n = index + 1;
    if (shuffle && activeQueue.length > 1) {
      do n = Math.floor(Math.random() * activeQueue.length);
      while (n === index);
    } else if (n >= activeQueue.length) {
      if (waveActive || repeat === "all" || !auto) n = 0;
      else {
        ytCtl.pause();
        bgPause();
        scStop();
        keepAlive(false);
        set({ playing: false, streamMode: false });
        return;
      }
    }
    get().play(activeQueue, n, waveActive);
  },

  prev: () => {
    const { queue, index, time, waveActive } = get();
    if (!queue.length) return;
    if (time > 3) {
      if (get().streamMode || get().bg) get().seek(0);
      else ytCtl.seek(0);
      set({ time: 0 });
      return;
    }
    get().play(queue, (index - 1 + queue.length) % queue.length, waveActive);
  },

  toggle: () => {
    const { playing, current, queue } = get();
    if (!current) {
      const list = get().catalog;
      if (list.length) get().play(list, Math.floor(Math.random() * list.length));
      else if (queue.length) get().play(queue, 0);
      return;
    }
    if (get().streamMode) {
      // no clip for this track: the stream (our <audio> or the SoundCloud embed) is the player
      const sc = get().streamKind === "sc";
      if (playing) {
        if (sc) scPause();
        else bgPause();
      } else if (get().streamUrl) {
        (sc ? scPlay(get().streamUrl!, get().time) : bgPlay(get().streamUrl!, get().time)).then((ok) => {
          if (ok || get().current?.ytId !== current.ytId || !get().streamMode) return;
          if (sc) scStop();
          set({ streamMode: false, playing: true }); // the stream is gone too → next track
          get().onPlayerError();
        });
      }
      set({ playing: !playing });
      return;
    }
    bgBless();
    if (playing) {
      ytCtl.pause();
      keepAlive(false);
    } else {
      ytCtl.play();
      keepAlive(true);
    }
    set({ playing: !playing });
  },

  seek: (t) => {
    if (get().streamMode && get().streamKind === "sc") scSeek(t);
    else if (get().bg || get().streamMode) bgSeek(t);
    else ytCtl.seek(t);
    set({ time: t });
  },

  setVolume: (v) => {
    ytCtl.setVolume(v);
    bgVolume(v);
    if (get().streamMode && get().streamKind === "sc") scSetVolume(v);
    set({ volume: v });
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeat: () => set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })),

  toggleLike: async (t) => {
    if (!get().user) {
      set({ authOpen: true, pendingLike: t }); // applied as soon as the login goes through
      return;
    }
    const was = !!get().liked[t.ytId];
    set((s) => {
      const liked = { ...s.liked };
      if (was) delete liked[t.ytId];
      else liked[t.ytId] = true;
      return { liked };
    });
    try {
      const r = await fetch("/api/likes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ track: t }) });
      if (!r.ok) throw new Error();
      get().showToast(was ? "Убрано из любимого" : "Добавлено в любимое");
      get().refreshLikes();
    } catch {
      set((s) => {
        const liked = { ...s.liked };
        if (was) liked[t.ytId] = true;
        else delete liked[t.ytId];
        return { liked };
      });
    }
  },

  refreshLikes: async () => {
    if (!get().user) return;
    try {
      const r = await fetch("/api/likes");
      if (r.ok) {
        const j = await r.json();
        set({ likedTracks: j.tracks });
      }
    } catch {}
  },

  // panels are mutually exclusive: opening one closes the profile cabinet
  setPanel: (p) => set((s) => ({ panel: s.panel === p ? null : p, sourceMenu: false, profileOpen: false })),
  openHome: (v) => set({ panel: "home", sourceMenu: false, profileOpen: false, homeView: v ?? { kind: "browse" } }),

  setLyrics: (v) => {
    try {
      localStorage.setItem("aura_lyrics", v ? "1" : "0");
    } catch {}
    // the column lives on the stage: switching it on closes whatever sheet was open
    if (typeof document !== "undefined") document.documentElement.classList.toggle("lyrics-on", v);
    set({ lyricsOpen: v, ...(v ? { panel: null, sourceMenu: false, profileOpen: false } : {}) });
  },

  showToast: (m) => {
    clearTimeout(toastTimer);
    set({ toast: m });
    toastTimer = setTimeout(() => set({ toast: null }), 3200);
  },

  onPlayerState: (s) => {
    // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
    set({ playerState: s });
    // in the background / without a clip the audio stream plays instead — the clip must stay silent
    if (get().bg || get().streamMode) {
      if (s === 1) ytCtl.pause();
      return;
    }
    if (s === 0) get().next(true);
    else if (s === 1) {
      errorStreak = 0;
      keepAlive(true);
      set({ playing: true, buffering: false, duration: ytCtl.duration() || get().duration });
    } else if (s === 2) {
      keepAlive(false);
      set({ playing: false });
    } else if (s === 3) set({ buffering: true });
  },

  onPlayerError: () => {
    if (get().bg || get().streamMode) return; // the clip is not the sound source right now
    const skipAfterError = () => {
      errorStreak++;
      const { queue } = get();
      if (errorStreak > Math.min(queue.length, 4)) {
        get().showToast("Не удалось воспроизвести — трек недоступен");
        keepAlive(false);
        set({ playing: false, buffering: false });
        return;
      }
      get().showToast("Этот трек недоступен — переключаю на следующий");
      autoSkip = true;
      setTimeout(() => {
        get().next(false);
        autoSkip = false;
      }, 500);
    };
    const cur = get().current;
    if (!cur) return skipAfterError();
    const stillHere = () => get().current?.ytId === cur.ytId && !get().streamMode && !get().bg;
    // 0) other videos of the same song, one by one → 1) audio stream with the cover → 2) skip
    const stage = errorStage.get(cur.ytId) ?? 0;
    if (stage >= 2) return skipAfterError();

    const alt = altQueue.shift();
    if (alt) {
      if (stillHere()) {
        ytCtl.load(alt.ytId);
        set({ coverOnly: true, playing: true, buffering: true, ...(alt.duration ? { duration: alt.duration } : {}) });
      }
      return;
    }

    if (stage === 0) {
      errorStage.set(cur.ytId, 1);
      get().showToast("Клип недоступен — ищу другую версию");
      (async () => {
        try {
          const qs = new URLSearchParams({ artist: cur.artist, title: cur.title, exclude: cur.ytId });
          const r = await fetch(`/api/fallback?${qs}`);
          const j = r.ok ? await r.json() : null;
          if (Array.isArray(j?.candidates)) altQueue = j.candidates.filter((c: { ytId?: unknown }) => typeof c?.ytId === "string");
          else if (j?.ytId) altQueue = [{ ytId: j.ytId, duration: j.duration }];
        } catch {}
        if (stillHere()) get().onPlayerError(); // loads the first alternative, or moves on to the audio stream
      })();
      return;
    }

    errorStage.set(cur.ytId, 2);
    get().showToast("Видео нет — ищу аудиоверсию");
    (async () => {
      try {
        const qs = new URLSearchParams({ ytId: cur.ytId, artist: cur.artist, title: cur.title, duration: String(cur.duration || 0) });
        if (cur.scId) qs.set("scId", cur.scId);
        if (get().eqProcessing) qs.set("eq", "1");
        const r = await fetch(`/api/audio?${qs}`);
        const j = r.ok ? await r.json() : null;
        if (j?.url && stillHere() && !(j.format === "hls" && !get().eqProcessing && !canPlayHls())) {
          if (await get().playStream(j.url, get().time)) return;
        }
        // no plain stream (or it did not start): the official SoundCloud embed plays it anyway
        if (j?.scUrl && stillHere()) {
          if (await get().playSc(j.scUrl, get().time)) return;
        }
      } catch {}
      if (stillHere()) skipAfterError();
    })();
  },

  /** No playable clip: the audio stream plays the track with the cover shown. */
  playStream: async (url, pos) => {
    const cur = get().current;
    scStop(); // the SoundCloud embed and the plain stream must never sound together
    const ok = await bgPlay(url, pos ?? get().time);
    if (!ok) return false;
    if (get().current?.ytId !== cur?.ytId) {
      bgPause(); // the listener moved on while the stream was starting
      return false;
    }
    anchorPause();
    ytCtl.pause();
    set({ streamMode: true, streamKind: "audio", streamUrl: url, coverOnly: true, bg: false, playing: true, buffering: false });
    return true;
  },

  /** No playable clip and no plain stream: the official SoundCloud embed plays the track with the cover shown. */
  playSc: async (trackUrl, pos) => {
    if (get().eqProcessing) disableAudioProcessing();
    bgPause(); // the plain stream and the SoundCloud embed must never sound together
    const cur = get().current;
    const ok = await scPlay(trackUrl, pos ?? get().time);
    if (!ok) return false;
    if (get().current?.ytId !== cur?.ytId) {
      scStop(); // the listener moved on while the embed was loading
      return false;
    }
    ytCtl.pause();
    keepAlive(true); // the silent anchor keeps the page alive while the embed plays
    set({ streamMode: true, streamKind: "sc", streamUrl: trackUrl, coverOnly: true, bg: false, eqProcessing: false, playing: true, buffering: false });
    return true;
  },

}));
