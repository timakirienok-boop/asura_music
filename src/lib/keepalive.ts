"use client";
import { isHlsProxy, playHls, stopHls } from "./hlsMedia";

const ANCHOR_ID = "aura-keepalive"; // silent loop: keeps the page's audio session alive
const MUSIC_ID = "aura-bgmusic"; // the stream that carries the music while the page is hidden

/** 2 s of an inaudible 440 Hz tone (about -69 dBFS) as a WAV blob URL. */
function quietToneUrl(): string {
  const rate = 8000;
  const n = rate * 2;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 12), true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

let silent: string | null = null;
const silentUrl = () => (silent ??= quietToneUrl());
const anchor = () => document.getElementById(ANCHOR_ID) as HTMLAudioElement | null;
const music = () => document.getElementById(MUSIC_ID) as HTMLAudioElement | null;

let endedCb: (() => void) | null = null;
let errorCb: (() => void) | null = null;
let blessed = false;

function bindMusic(m: HTMLAudioElement) {
  m.addEventListener("ended", () => endedCb?.());
  m.addEventListener("error", () => errorCb?.());
}

/**
 * iOS: a page's audio session is "ambient" by default — the ringer switch mutes it and the page
 * is suspended the moment it goes to the background. "playback" keeps the audio (and the page)
 * alive behind the lock screen.
 */
export function requestBackgroundAudio() {
  try {
    const n = navigator as Navigator & { audioSession?: { type: string } };
    if (n.audioSession && n.audioSession.type !== "playback") n.audioSession.type = "playback";
  } catch {}
}

/**
 * Two hidden <audio> elements. The anchor plays a near-silent loop while music plays, so the
 * page keeps its own audio session and the OS shows our Media Session controls. The second
 * element is preloaded with the stream that takes over when the page is hidden (see lib/bgaudio.tsx).
 */
export function mountKeepAlive(): () => void {
  if (anchor()) return () => {};
  const mk = (id: string) => {
    const a = document.createElement("audio");
    a.id = id;
    a.preload = "auto";
    a.setAttribute("playsinline", "");
    a.style.display = "none";
    a.src = silentUrl();
    document.body.appendChild(a);
    return a;
  };
  const a = mk(ANCHOR_ID);
  a.loop = true;
  const m = mk(MUSIC_ID);
  bindMusic(m);
  return () => {
    a.pause();
    const currentMusic = music();
    currentMusic?.pause();
    a.remove();
    currentMusic?.remove();
  };
}

export function musicElement() {
  return music();
}

/**
 * Web Audio needs a CORS-enabled media element. Replacing the element (rather than attaching
 * a source to a cross-origin element) keeps the existing player usable if a stream has no CORS
 * headers: the equalizer can be switched off and a normal element is restored.
 */
export function replaceMusicElement(cors: boolean): HTMLAudioElement | null {
  stopHls();
  const old = music();
  if (!old) return null;
  const fresh = document.createElement("audio");
  fresh.id = MUSIC_ID;
  fresh.preload = old.preload;
  fresh.loop = old.loop;
  fresh.volume = old.volume;
  fresh.muted = old.muted;
  fresh.style.display = "none";
  fresh.setAttribute("playsinline", "");
  if (cors) fresh.crossOrigin = "anonymous";
  const src = old.getAttribute("src");
  if (src) fresh.src = src;
  bindMusic(fresh);
  const position = old.currentTime || 0;
  const shouldResume = !old.paused;
  old.pause();
  old.remove();
  document.body.appendChild(fresh);
  // Keep the media session alive during the short Web Audio hand-over.
  if (shouldResume) void fresh.play().catch(() => {});
  if (position > 0) {
    const seek = () => {
      try {
        fresh.currentTime = position;
      } catch {}
    };
    if (fresh.readyState >= 1) seek();
    else fresh.addEventListener("loadedmetadata", seek, { once: true });
  }
  return fresh;
}

/** Anchor on / off. Must also be called from a user gesture — browsers block audio outside one. */
export function keepAlive(on: boolean) {
  const a = anchor();
  if (!a) return;
  if (on) {
    requestBackgroundAudio();
    if (a.paused) a.play().catch(() => {});
  } else if (!a.paused) a.pause();
}

export function anchorPause() {
  const a = anchor();
  if (a && !a.paused) a.pause();
}

/**
 * Call from a tap (play / pause click). iOS only lets an element play later without a tap if the
 * user started it once, so the music element is started — with the silent loop — and stopped
 * again inside the same gesture.
 */
export function bgBless() {
  requestBackgroundAudio();
  const m = music();
  if (!m || blessed) return;
  blessed = true;
  m.src = silentUrl();
  try {
    const p = m.play();
    m.pause();
    if (p) p.catch(() => {});
  } catch {}
}

/** Loads the stream ahead of time, so switching to it in the background is instant. */
export function bgPreload(url: string) {
  const m = music();
  if (!m || isHlsProxy(url)) return;
  const same = m.getAttribute("src") === url || m.src === new URL(url, window.location.href).href;
  if (!same) {
    stopHls();
    m.src = url;
  }
}

/** Plays the stream from `pos` seconds on the music element. */
export function bgPlay(url: string, pos: number): Promise<boolean> {
  const m = music();
  if (!m) return Promise.resolve(false);
  if (isHlsProxy(url)) return playHls(m, url, pos);
  stopHls();
  const seek = () => {
    try {
      if (pos > 0 && m.duration > 1) m.currentTime = Math.min(pos, m.duration - 1);
    } catch {}
  };
  const same = m.getAttribute("src") === url || m.src === new URL(url, window.location.href).href;
  if (!same) {
    m.src = url; // a new source starts from 0 on its own
    if (pos > 0) {
      if (m.readyState >= 1) seek();
      else m.addEventListener("loadedmetadata", seek, { once: true });
    }
  } else {
    try {
      m.currentTime = pos; // same source (repeat / restart): always jump, even back to 0
    } catch {}
  }
  return m.play().then(() => true).catch(() => false);
}

export function bgVolume(v: number) {
  const m = music();
  if (m) m.volume = Math.min(1, Math.max(0, v / 100));
}

/** Stops the stream and returns the position it stopped at. */
export function bgPause(): number {
  const m = music();
  if (!m) return 0;
  const pos = m.currentTime || 0;
  m.pause();
  return pos;
}

/** Safari / iOS play HLS natively; other browsers only MP3. */
export const canPlayHls = () => !!document.createElement("audio").canPlayType("application/vnd.apple.mpegurl");

export const bgTime = () => music()?.currentTime ?? 0;
export const bgPaused = () => music()?.paused ?? true;
export const bgEnded = () => music()?.ended ?? false;
export const bgDuration = () => {
  const d = music()?.duration;
  return d && isFinite(d) ? d : 0;
};
export function bgSeek(t: number) {
  const m = music();
  if (!m) return;
  try {
    m.currentTime = t;
  } catch {}
}
export const onBgEnded = (cb: () => void) => {
  endedCb = cb;
};
export const onBgError = (cb: () => void) => {
  errorCb = cb;
};
