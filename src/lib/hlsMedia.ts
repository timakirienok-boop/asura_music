"use client";
import type Hls from "hls.js";

let instance: Hls | null = null;
let owner: HTMLAudioElement | null = null;
let source = "";
let generation = 0;
let pending: ((ok: boolean) => void) | null = null;

export function isHlsProxy(url: string) {
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin === window.location.origin && parsed.pathname === "/api/audio/hls";
  } catch {
    return false;
  }
}

export function stopHls() {
  generation++;
  const resolve = pending;
  pending = null;
  resolve?.(false);
  if (instance) {
    try { instance.destroy(); } catch {}
  }
  instance = null;
  owner = null;
  source = "";
}

function seekWhenReady(element: HTMLAudioElement, position: number) {
  if (position <= 0) return;
  const seek = () => {
    try { element.currentTime = position; } catch {}
  };
  if (element.readyState >= 1) seek();
  else element.addEventListener("loadedmetadata", seek, { once: true });
}

/** Play a same-origin HLS playlist, using native HLS where available and hls.js elsewhere. */
export async function playHls(element: HTMLAudioElement, url: string, position: number): Promise<boolean> {
  if (instance && owner === element && source === url) {
    seekWhenReady(element, position);
    try {
      await element.play();
      return true;
    } catch {
      return false;
    }
  }

  stopHls();
  const myGeneration = generation;
  if (element.canPlayType("application/vnd.apple.mpegurl")) {
    element.src = url;
    seekWhenReady(element, position);
    try {
      await element.play();
      return myGeneration === generation;
    } catch {
      return false;
    }
  }

  const { default: Hls } = await import("hls.js");
  if (myGeneration !== generation || !Hls.isSupported()) return false;
  const hls = new Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 60 });
  instance = hls;
  owner = element;
  source = url;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pending === finish) pending = null;
      if (!ok && instance === hls) {
        try { hls.destroy(); } catch {}
        instance = null;
        owner = null;
        source = "";
      }
      resolve(ok);
    };
    pending = finish;
    timer = setTimeout(() => finish(false), 15000);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (myGeneration !== generation || instance !== hls) {
        finish(false);
        return;
      }
      seekWhenReady(element, position);
      element.play().then(() => {
        if (myGeneration !== generation) finish(false);
        else finish(true);
      }).catch(() => finish(false));
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (myGeneration !== generation) return;
      if (data.fatal) finish(false);
      else if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
    });
    hls.attachMedia(element);
    hls.loadSource(url);
  });
}
