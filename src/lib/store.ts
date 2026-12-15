"use client";
import { create } from "zustand";
import { ytCtl } from "./ytplayer";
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
  showToast: (m: string) => void;
  onPlayerState: (s: number) => void;
  onPlayerError: () => void;
  refreshLikes: () => Promise<void>;
};

let errorStreak = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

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
    ytCtl.load(t.ytId);
    set({ queue: list, index: i, current: t, playing: true, buffering: true, time: 0, duration: t.duration });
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
    if (playing) ytCtl.pause();
    else ytCtl.play();
    set({ playing: !playing });
  },

  seek: (t) => {
    ytCtl.seek(t);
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

  setPanel: (p) => set((s) => ({ panel: s.panel === p ? null : p, sourceMenu: false })),
  openHome: (v) => set({ panel: "home", sourceMenu: false, homeView: v ?? { kind: "browse" } }),

  showToast: (m) => {
    clearTimeout(toastTimer);
    set({ toast: m });
    toastTimer = setTimeout(() => set({ toast: null }), 3200);
  },

  onPlayerState: (s) => {
    // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
    if (s === 0) get().next(true);
    else if (s === 1) {
      errorStreak = 0;
      set({ playing: true, buffering: false, duration: ytCtl.duration() || get().duration });
    } else if (s === 2) set({ playing: false });
    else if (s === 3) set({ buffering: true });
  },

  onPlayerError: () => {
    errorStreak++;
    const { queue } = get();
    if (errorStreak > Math.min(queue.length, 4)) {
      get().showToast("Не удалось воспроизвести — трек недоступен для встраивания");
      set({ playing: false, buffering: false });
      return;
    }
    get().showToast("Этот клип недоступен — переключаю на следующий");
    setTimeout(() => get().next(false), 500);
  },
}));
