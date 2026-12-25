/* eslint-disable @typescript-eslint/no-explicit-any */
// Thin singleton around the YouTube IFrame Player (full-length audio + music video clip).

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

type Ctl = {
  player: any;
  ready: boolean;
  pending: string | null;
  volume: number;
  load: (id: string) => void;
  play: () => void;
  pause: () => void;
  seek: (s: number) => void;
  setVolume: (v: number) => void;
  time: () => number;
  duration: () => number;
};

export const ytCtl: Ctl = {
  player: null,
  ready: false,
  pending: null,
  volume: 80,
  load(id) {
    if (this.ready && this.player) this.player.loadVideoById({ videoId: id, suggestedQuality: "hd1080" });
    else this.pending = id;
  },
  play() {
    this.player?.playVideo?.();
  },
  pause() {
    this.player?.pauseVideo?.();
  },
  seek(s) {
    this.player?.seekTo?.(s, true);
  },
  setVolume(v) {
    this.volume = v;
    this.player?.setVolume?.(v);
  },
  time() {
    return this.player?.getCurrentTime?.() ?? 0;
  },
  duration() {
    return this.player?.getDuration?.() ?? 0;
  },
};

let apiPromise: Promise<void> | null = null;
export function loadYouTubeAPI(): Promise<void> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    if (window.YT?.Player) return resolve();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => resolve(); // app still works without the player (UI only)
    document.head.appendChild(s);
    setTimeout(resolve, 8000);
  });
  return apiPromise;
}

export function createPlayer(
  el: HTMLElement,
  h: { onState: (state: number) => void; onError: (code: number) => void; onReady: () => void },
) {
  if (!window.YT?.Player) return;
  // Only one player may exist: a leftover instance keeps its own audio playing, so the same
  // track would be heard twice (slightly out of sync) after a remount.
  if (ytCtl.player) {
    try {
      ytCtl.player.destroy?.();
    } catch {}
    ytCtl.player = null;
    ytCtl.ready = false;
  }
  ytCtl.player = new window.YT.Player(el, {
    width: "100%",
    height: "100%",
    playerVars: {
      controls: 0,
      disablekb: 1,
      fs: 0,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      iv_load_policy: 3,
      cc_load_policy: 0,
      origin: window.location.origin,
    },
    events: {
      onReady: () => {
        ytCtl.ready = true;
        ytCtl.player.setVolume(ytCtl.volume);
        if (ytCtl.pending) {
          ytCtl.player.loadVideoById({ videoId: ytCtl.pending, suggestedQuality: "hd1080" });
          ytCtl.pending = null;
        }
        h.onReady();
      },
      onStateChange: (e: any) => h.onState(e.data),
      onError: (e: any) => h.onError(e.data),
    },
  });
}
