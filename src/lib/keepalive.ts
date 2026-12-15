"use client";

const ID = "aura-keepalive";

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
const el = () => document.getElementById(ID) as HTMLAudioElement | null;

let endedCb: (() => void) | null = null;
let errorCb: (() => void) | null = null;

/**
 * Hidden <audio> that plays while music plays. On screen it holds a near-silent loop: the page
 * keeps its own audio session, so the browser does not suspend the tab in the background and the
 * OS shows our Media Session controls. While the page is hidden it carries the real music
 * (a stream from /api/audio) instead — see lib/bgaudio.tsx.
 */
export function mountKeepAlive(): () => void {
  if (el()) return () => {};
  const a = document.createElement("audio");
  a.id = ID;
  a.loop = true;
  a.preload = "auto";
  a.setAttribute("playsinline", "");
  a.style.display = "none";
  a.src = silentUrl();
  a.addEventListener("ended", () => endedCb?.());
  a.addEventListener("error", () => errorCb?.());
  document.body.appendChild(a);
  return () => {
    a.pause();
    a.remove();
  };
}

/** Must also be called from a user gesture (play / pause click) — browsers block audio outside one. */
export function keepAlive(on: boolean) {
  const a = el();
  if (!a) return;
  if (on) {
    if (a.paused) a.play().catch(() => {});
  } else if (!a.paused) a.pause();
}

/** Switches the element to a music stream and plays it from `pos` seconds. */
export function bgPlay(url: string, pos: number): Promise<boolean> {
  const a = el();
  if (!a) return Promise.resolve(false);
  a.loop = false;
  const seek = () => {
    try {
      if (pos > 0 && a.duration > 1) a.currentTime = Math.min(pos, a.duration - 1);
    } catch {}
  };
  if (a.src !== url) {
    a.src = url; // a new source starts from 0 on its own
    if (pos > 0) {
      if (a.readyState >= 1) seek();
      else a.addEventListener("loadedmetadata", seek, { once: true });
    }
  } else {
    try {
      a.currentTime = pos; // same source (repeat / restart): always jump, even back to 0
    } catch {}
  }
  return a.play().then(() => true).catch(() => false);
}

/** Stops the stream, restores the silent loop and returns the position it stopped at. */
export function bgPause(): number {
  const a = el();
  if (!a) return 0;
  const pos = a.currentTime || 0;
  a.pause();
  a.src = silentUrl();
  a.loop = true;
  return pos;
}

export const bgTime = () => el()?.currentTime ?? 0;
export const bgPaused = () => el()?.paused ?? true;
export const bgEnded = () => el()?.ended ?? false;
export const bgDuration = () => {
  const d = el()?.duration;
  return d && isFinite(d) ? d : 0;
};
export function bgSeek(t: number) {
  const a = el();
  if (!a) return;
  try {
    a.currentTime = t;
  } catch {}
}
export const onBgEnded = (cb: () => void) => {
  endedCb = cb;
};
export const onBgError = (cb: () => void) => {
  errorCb = cb;
};
