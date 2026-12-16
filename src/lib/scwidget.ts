"use client";

/**
 * Official SoundCloud embed (w.soundcloud.com/player) driven through the Widget API.
 * It plays public tracks in full — including releases whose audio is DRM-protected, which a
 * plain <audio> element cannot play. The widget stays visible on the stage (SoundCloud requires
 * that); the app's own player bar drives it through the same store.
 */

type Widget = {
  play(): void;
  pause(): void;
  seekTo(ms: number): void;
  setVolume(v: number): void;
  bind(event: string, cb: (data?: { currentPosition?: number; relativePosition?: number }) => void): void;
};
type WidgetApi = ((el: HTMLIFrameElement) => Widget) & { Events: Record<string, string> };

declare global {
  interface Window {
    SC?: { Widget: WidgetApi };
  }
}

let host: HTMLElement | null = null;
let iframe: HTMLIFrameElement | null = null;
let widget: Widget | null = null;
let ready = false;
let playing = false;
let position = 0; // seconds
let duration = 0;
let volume = 80;
let trackUrl = "";
let apiPromise: Promise<void> | null = null;
let pending: { resolve: (ok: boolean) => void; timer: ReturnType<typeof setTimeout> } | null = null;
let endedCb: (() => void) | null = null;
let errorCb: (() => void) | null = null;

function loadApi(): Promise<void> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    if (window.SC?.Widget) return resolve();
    const s = document.createElement("script");
    s.src = "https://w.soundcloud.com/player/api.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
    setTimeout(resolve, 8000);
  });
  return apiPromise;
}

function settle(ok: boolean) {
  if (!pending) return;
  clearTimeout(pending.timer);
  const { resolve } = pending;
  pending = null;
  resolve(ok);
}

export function scStop() {
  settle(false);
  widget?.pause();
  iframe?.remove();
  iframe = null;
  widget = null;
  ready = false;
  playing = false;
  position = 0;
  duration = 0;
  trackUrl = "";
}

/** The element the widget is mounted into (rendered by components/ScHost.tsx). */
export function setScHost(el: HTMLElement | null) {
  host = el;
  if (!el) scStop();
}

/** Loads the track into the widget and plays it from `pos` seconds. Resolves false when it cannot. */
export async function scPlay(url: string, pos = 0): Promise<boolean> {
  await loadApi();
  const SC = window.SC;
  if (!SC?.Widget || !host) return false;
  if (iframe && trackUrl === url && ready && widget) {
    widget.seekTo(Math.max(0, pos) * 1000);
    widget.play();
    return true;
  }
  scStop();
  trackUrl = url;
  const f = document.createElement("iframe");
  f.allow = "autoplay; encrypted-media";
  f.title = "SoundCloud";
  f.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=false&visual=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false&buying=false&sharing=false&download=false`;
  host.appendChild(f);
  iframe = f;
  const w = (widget = SC.Widget(f));
  const ev = SC.Widget.Events;
  w.bind(ev.READY, () => {
    if (iframe !== f) return;
    ready = true;
    w.setVolume(volume);
    w.seekTo(Math.max(0, pos) * 1000);
    w.play();
    settle(true);
  });
  w.bind(ev.PLAY, () => {
    if (iframe === f) playing = true;
  });
  w.bind(ev.PAUSE, () => {
    if (iframe === f) playing = false;
  });
  w.bind(ev.PLAY_PROGRESS, (d) => {
    if (iframe !== f || typeof d?.currentPosition !== "number") return;
    position = d.currentPosition / 1000;
    if (d.relativePosition) duration = position / d.relativePosition;
  });
  w.bind(ev.SEEK, (d) => {
    if (iframe === f && typeof d?.currentPosition === "number") position = d.currentPosition / 1000;
  });
  w.bind(ev.FINISH, () => {
    if (iframe === f) {
      playing = false;
      endedCb?.();
    }
  });
  w.bind(ev.ERROR, () => {
    if (iframe === f) {
      playing = false;
      errorCb?.();
    }
  });
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      pending = null;
      resolve(ready);
    }, 15000);
    pending = { resolve, timer };
  });
}

export function scPause() {
  widget?.pause();
  playing = false;
}
export function scSeek(sec: number) {
  position = sec;
  widget?.seekTo(Math.max(0, sec) * 1000);
}
export function scSetVolume(v: number) {
  volume = v;
  widget?.setVolume(v);
}
export const scTime = () => position;
export const scDuration = () => duration;
export const scIsPlaying = () => playing;
export const onScEnded = (cb: () => void) => {
  endedCb = cb;
};
export const onScError = (cb: () => void) => {
  errorCb = cb;
};
