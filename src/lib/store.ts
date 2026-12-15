"use client";
import { create } from "zustand";
import { ytCtl } from "./ytplayer";
import { bgBless, bgSeek, keepAlive } from "./keepalive";
import type { Artist, Playlist, Track, User } from "./types";

export type Repeat = "off" | "all" | "one";
export type Panel = null | "home" | "search" | "import";
export type HomeView =
  | { kind: "browse" }
  | { kind: "artist"; slug: string }
  | { kind: "likes" }
  | { kind: "playlists" }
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
  /** last state reported by the YouTube player (-1 unstarted, 1 playing, 2 paused, 3 buffering, 5 cued) */
  playerState: number;
  playing: boolean;
  buffering: boolean;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: Repeat;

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
  play: (list: Track[], i: number) => void;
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
  refreshLikes: () => Promise<void>;
};

let errorStreak = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** ytIds whose clip already failed once in this playback — we then try an audio (cover) version before skipping */
const fallbackTried = new Set<string>();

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
  playerState: -1,
  playing: false,
  buffering: false,
  time: 0,
  duration: 0,
  volume: 80,
  shuffle: false,
  repeat: "off",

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

  play: (list, i) => {
    const t = list[i];
    if (!t) return;
    errorStreak = 0;
    fallbackTried.delete(t.ytId); // a fresh manual play may try the cover fallback again
    ytCtl.load(t.ytId);
    keepAlive(true); // inside the click: keeps the audio session alive in the background
    bgBless(); // …and lets the background-music element play later without a tap (iOS)
    set({ queue: list, index: i, current: t, coverOnly: !(t.hasClip ?? true), playing: true, buffering: true, time: 0, duration: t.duration, bgNote: null });
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: t.album,
        artwork: t.cover ? [{ src: t.cover, sizes: "500x500" }] : [],
      });
    }
  },

  next: (auto) => {
    const { queue, index, repeat, shuffle } = get();
    if (!queue.length) return;
    if (auto && repeat === "one") {
      ytCtl.seek(0);
      ytCtl.play();
      return;
    }
    let n = index + 1;
    if (shuffle && queue.length > 1) {
      do n = Math.floor(Math.random() * queue.length);
      while (n === index);
    } else if (n >= queue.length) {
      if (repeat === "all" || !auto) n = 0;
      else {
        ytCtl.pause();
        keepAlive(false);
        set({ playing: false });
        return;
      }
    }
    get().play(queue, n);
  },

  prev: () => {
    const { queue, index, time } = get();
    if (!queue.length) return;
    if (time > 3) {
      ytCtl.seek(0);
      set({ time: 0 });
      return;
    }
    get().play(queue, (index - 1 + queue.length) % queue.length);
  },

  toggle: () => {
    const { playing, current, queue } = get();
    if (!current) {
      const list = get().catalog;
      if (list.length) get().play(list, Math.floor(Math.random() * list.length));
      else if (queue.length) get().play(queue, 0);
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
    if (get().bg) bgSeek(t);
    else ytCtl.seek(t);
    set({ time: t });
  },

  setVolume: (v) => {
    ytCtl.setVolume(v);
    set({ volume: v });
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeat: () => set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })),

  toggleLike: async (t) => {
    if (!get().user) {
      set({ authOpen: true });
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
    // in the background the audio stream plays instead — the clip must stay silent
    if (get().bg) {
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
    if (get().bg) return; // the clip is not the sound source right now
    const skipAfterError = () => {
      errorStreak++;
      const { queue } = get();
      if (errorStreak > Math.min(queue.length, 4)) {
        get().showToast("Не удалось воспроизвести — трек недоступен, и аудиоверсии не нашлось");
        keepAlive(false);
        set({ playing: false, buffering: false });
        return;
      }
      get().showToast("Этот трек недоступен — переключаю на следующий");
      setTimeout(() => get().next(false), 500);
    };
    const cur = get().current;
    // Clip unavailable / not embeddable: don't die — find an audio version and keep
    // playing the same track with its cover (once per manual play of this track).
    if (cur && !fallbackTried.has(cur.ytId)) {
      fallbackTried.add(cur.ytId);
      get().showToast("Клип недоступен — включаю трек с обложкой");
      (async () => {
        try {
          const qs = new URLSearchParams({ artist: cur.artist, title: cur.title, exclude: cur.ytId });
          const r = await fetch(`/api/fallback?${qs}`);
          const j = r.ok ? await r.json() : null;
          if (j?.ytId && get().current?.ytId === cur.ytId) {
            ytCtl.load(j.ytId);
            set({ coverOnly: true, playing: true, buffering: true, ...(j.duration ? { duration: j.duration } : {}) });
            return;
          }
        } catch {}
        skipAfterError();
      })();
      return;
    }
    skipAfterError();
  },
}));
