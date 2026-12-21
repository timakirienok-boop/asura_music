"use client";
import type Hls from "hls.js";
import { getAudioLevels, isAudioProcessingEnabled, type AudioLevels } from "./equalizer";

type AnalysisTrack = {
  ytId: string;
  artist: string;
  title: string;
  duration: number;
  scId?: string;
};

let context: AudioContext | null = null;
let element: HTMLAudioElement | null = null;
let sourceNode: MediaElementAudioSourceNode | null = null;
let analyser: AnalyserNode | null = null;
let silent: GainNode | null = null;
let hls: Hls | null = null;
let frequencyData = new Uint8Array(0);
let timeData = new Uint8Array(0);
let activeKey = "";
let starting = false;
let generation = 0;

function reset() {
  if (hls) {
    try { hls.destroy(); } catch {}
    hls = null;
  }
  if (element) {
    element.pause();
    element.removeAttribute("src");
    try { element.load(); } catch {}
    element.remove();
  }
  try { sourceNode?.disconnect(); } catch {}
  try { analyser?.disconnect(); } catch {}
  try { silent?.disconnect(); } catch {}
  const oldContext = context;
  context = null;
  element = null;
  sourceNode = null;
  analyser = null;
  silent = null;
  frequencyData = new Uint8Array(0);
  timeData = new Uint8Array(0);
  activeKey = "";
  starting = false;
  if (oldContext && oldContext.state !== "closed") void oldContext.close().catch(() => {});
}

export function stopMusicAnalysis() {
  generation++;
  reset();
}

export function pauseMusicAnalysis() {
  if (element && !element.paused) element.pause();
}

function seekWhenReady(audio: HTMLAudioElement, position: number) {
  const seek = () => {
    try {
      const target = Math.max(0, position);
      const duration = audio.duration;
      audio.currentTime = Number.isFinite(duration) && duration > 1
        ? Math.min(target, duration - 0.1)
        : target;
    } catch {}
  };
  if (audio.readyState >= 1) seek();
  else audio.addEventListener("loadedmetadata", seek, { once: true });
}

/** Keep the silent analysis stream close to the audible player without audible drift. */
export function syncMusicAnalysis(position: number) {
  if (!element || !context || element.paused || element.seeking || !Number.isFinite(position)) return;
  if (Math.abs(element.currentTime - position) > 0.2) {
    try { element.currentTime = position; } catch {}
  }
}

/**
 * Use the EQ analyser when it is active, otherwise read the independent silent stream.
 * The latter is routed through a zero-gain node, so it can analyse audio without doubling it.
 */
export function getMusicLevels(): AudioLevels | null {
  if (isAudioProcessingEnabled()) return getAudioLevels();
  if (!analyser || !context || context.state !== "running" || !element || element.paused) return null;
  if (frequencyData.length !== analyser.frequencyBinCount) {
    frequencyData = new Uint8Array(analyser.frequencyBinCount);
  }
  analyser.getByteFrequencyData(frequencyData);
  if (timeData.length !== analyser.fftSize) timeData = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(timeData);
  let timeSum = 0;
  for (const value of timeData) {
    const sample = (value - 128) / 128;
    timeSum += sample * sample;
  }
  const rms = Math.sqrt(timeSum / Math.max(1, timeData.length));
  const average = (from: number, to: number) => {
    const start = Math.max(0, Math.min(frequencyData.length, from));
    const end = Math.max(start, Math.min(frequencyData.length, to));
    if (end === start) return 0;
    let sum = 0;
    for (let i = start; i < end; i++) sum += frequencyData[i] ?? 0;
    return sum / (end - start) / 255;
  };
  const count = frequencyData.length;
  const bands = Array.from({ length: 32 }, (_, i) => {
    const from = Math.floor((i / 32) * count);
    const to = Math.max(from + 1, Math.floor(((i + 1) / 32) * count));
    return average(from, to);
  });
  return {
    energy: average(0, count),
    rms,
    bass: average(0, Math.max(1, Math.floor(count * 0.12))),
    mid: average(Math.floor(count * 0.12), Math.floor(count * 0.55)),
    treble: average(Math.floor(count * 0.55), count),
    bands,
  };
}

/**
 * Start a same-origin, silent analysis stream for a track. This is deliberately separate
 * from the audible YouTube/SoundCloud element: cross-origin iframe audio cannot be captured.
 */
export async function startMusicAnalysis(track: AnalysisTrack, position: number | (() => number)) {
  const currentPosition = () => typeof position === "function" ? position() : position;
  if (activeKey === track.ytId && element && !starting) {
    if (document.hidden) return;
    if (element.paused) {
      try {
        await context?.resume();
        if (document.hidden) return;
        seekWhenReady(element, currentPosition());
        await element.play();
      } catch {}
    }
    return;
  }
  if (starting && activeKey === track.ytId) return;

  const myGeneration = ++generation;
  reset();
  activeKey = track.ytId;
  starting = true;
  try {
    const qs = new URLSearchParams({
      ytId: track.ytId,
      artist: track.artist,
      title: track.title,
      duration: String(track.duration || 0),
      eq: "1",
    });
    if (track.scId) qs.set("scId", track.scId);
    const response = await fetch(`/api/audio?${qs}`);
    if (myGeneration !== generation) return;
    if (document.hidden) {
      reset();
      return;
    }
    const data = response.ok ? await response.json() : null;
    if (!data?.url) {
      activeKey = "";
      return;
    }
    const url = new URL(data.url, window.location.href);
    if (url.origin !== window.location.origin) return;

    const audio = document.createElement("audio");
    audio.preload = "auto";
    audio.crossOrigin = "anonymous";
    audio.style.display = "none";
    audio.setAttribute("playsinline", "");
    document.body.appendChild(audio);

    const AudioContextClass = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const source = ctx.createMediaElementSource(audio);
    const tap = ctx.createAnalyser();
    tap.fftSize = 256;
    tap.smoothingTimeConstant = 0.65;
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(tap);
    tap.connect(mute);
    mute.connect(ctx.destination);

    context = ctx;
    element = audio;
    sourceNode = source;
    analyser = tap;
    silent = mute;
    frequencyData = new Uint8Array(tap.frequencyBinCount);
    timeData = new Uint8Array(tap.fftSize);
    await ctx.resume();
    if (myGeneration !== generation) return;
    if (document.hidden) {
      reset();
      return;
    }

    if (data.format === "hls" && !audio.canPlayType("application/vnd.apple.mpegurl")) {
      const { default: Hls } = await import("hls.js");
      if (myGeneration !== generation || !Hls.isSupported()) return;
      if (document.hidden) {
        reset();
        return;
      }
      const instance = new Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 30 });
      hls = instance;
      instance.on(Hls.Events.MANIFEST_PARSED, () => {
        if (myGeneration !== generation) return;
        if (document.hidden) {
          pauseMusicAnalysis();
          return;
        }
        seekWhenReady(audio, currentPosition());
        void audio.play().catch(() => {});
      });
      instance.on(Hls.Events.ERROR, (_event, eventData) => {
        if (myGeneration === generation && eventData.fatal) pauseMusicAnalysis();
      });
      instance.attachMedia(audio);
      instance.loadSource(url.href);
    } else {
      audio.src = url.href;
      seekWhenReady(audio, currentPosition());
      await audio.play();
      syncMusicAnalysis(currentPosition());
    }
  } catch {
    if (myGeneration === generation) reset();
  } finally {
    if (myGeneration === generation) starting = false;
  }
}
