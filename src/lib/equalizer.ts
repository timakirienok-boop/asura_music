"use client";
import { musicElement, replaceMusicElement } from "./keepalive";

export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export type EqSettings = {
  bands: number[];
  preamp: number;
  preset: string;
};

export type EqPreset = {
  id: string;
  name: string;
  bands: number[];
  preamp: number;
};

export const DEFAULT_EQ_SETTINGS: EqSettings = {
  bands: EQ_BANDS.map(() => 0),
  preamp: 0,
  preset: "flat",
};

export const EQ_PRESETS: EqPreset[] = [
  { id: "flat", name: "Плоский", bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preamp: 0 },
  { id: "bass", name: "Бас", bands: [7, 6, 4, 2, 0, 0, 0, 0, 0, 0], preamp: -1 },
  { id: "vocal", name: "Вокал", bands: [-2, -1, 0, 2, 4, 4, 2, 0, -1, -2], preamp: 0 },
  { id: "v", name: "V-форма", bands: [5, 4, 2, 0, -1, 0, 2, 4, 5, 5], preamp: -1 },
  { id: "electronic", name: "Электроника", bands: [4, 5, 3, 1, 0, 1, 3, 5, 6, 5], preamp: -1 },
  { id: "lofi", name: "Lo-fi", bands: [3, 2, 1, 0, -2, -3, -4, -5, -6, -7], preamp: 1 },
];

const STORAGE_KEY = "aura_equalizer_v1";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function loadEqSettings(): EqSettings {
  if (typeof window === "undefined") return { ...DEFAULT_EQ_SETTINGS, bands: [...DEFAULT_EQ_SETTINGS.bands] };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<EqSettings> | null;
    if (!raw) return { ...DEFAULT_EQ_SETTINGS, bands: [...DEFAULT_EQ_SETTINGS.bands] };
    const bands = Array.isArray(raw.bands) && raw.bands.length === EQ_BANDS.length
      ? raw.bands.map((n) => clamp(Number(n) || 0, -12, 12))
      : [...DEFAULT_EQ_SETTINGS.bands];
    return {
      bands,
      preamp: clamp(Number(raw.preamp) || 0, -6, 6),
      preset: typeof raw.preset === "string" ? raw.preset : "custom",
    };
  } catch {
    return { ...DEFAULT_EQ_SETTINGS, bands: [...DEFAULT_EQ_SETTINGS.bands] };
  }
}

export function saveEqSettings(settings: EqSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ bands: settings.bands, preamp: settings.preamp, preset: settings.preset }));
  } catch {}
}

let context: AudioContext | null = null;
let source: MediaElementAudioSourceNode | null = null;
let filters: BiquadFilterNode[] = [];
let output: GainNode | null = null;
let attached: HTMLMediaElement | null = null;
let latest: EqSettings = { ...DEFAULT_EQ_SETTINGS, bands: [...DEFAULT_EQ_SETTINGS.bands] };

function disconnectGraph() {
  try { source?.disconnect(); } catch {}
  for (const filter of filters) {
    try { filter.disconnect(); } catch {}
  }
  try { output?.disconnect(); } catch {}
  source = null;
  filters = [];
  output = null;
  attached = null;
}

export function applyEqSettings(settings: EqSettings) {
  latest = { ...settings, bands: [...settings.bands] };
  if (!context || !filters.length || !output) return;
  const now = context.currentTime;
  filters.forEach((filter, i) => filter.gain.setTargetAtTime(clamp(settings.bands[i] ?? 0, -12, 12), now, 0.035));
  output.gain.setTargetAtTime(Math.pow(10, clamp(settings.preamp, -6, 6) / 20), now, 0.035);
}

async function attach(element: HTMLMediaElement) {
  if (attached === element && source && context) {
    await context.resume();
    applyEqSettings(latest);
    return true;
  }
  disconnectGraph();
  const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return false;
  if (!context || context.state === "closed") context = new AudioContextClass();
  source = context.createMediaElementSource(element);
  filters = EQ_BANDS.map((frequency) => {
    const filter = context!.createBiquadFilter();
    filter.type = "peaking";
    filter.frequency.value = frequency;
    filter.Q.value = 1.1;
    filter.gain.value = 0;
    return filter;
  });
  output = context.createGain();
  source.connect(filters[0]);
  for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1]);
  filters[filters.length - 1].connect(output);
  output.connect(context.destination);
  attached = element;
  applyEqSettings(latest);
  await context.resume();
  return true;
}

async function resumeAfterReplace(element: HTMLMediaElement, wasPlaying: boolean, position: number): Promise<boolean> {
  if (position > 0) {
    try { element.currentTime = position; } catch {}
  }
  if (!wasPlaying) return true;
  try {
    await element.play();
    return true;
  } catch {
    return false;
  }
}

/** Enable real Web Audio processing on the plain <audio> stream used by the player. */
export async function enableAudioProcessing(settings: EqSettings): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const old = musicElement();
  if (!old) return false;
  const wasPlaying = !old.paused;
  const position = old.currentTime || 0;
  disconnectGraph();
  const fresh = replaceMusicElement(true);
  if (!fresh) return false;
  latest = { ...settings, bands: [...settings.bands] };
  try {
    const ok = await attach(fresh);
    if (!ok) throw new Error("Web Audio is unavailable");
    const resumed = await resumeAfterReplace(fresh, wasPlaying, position);
    if (!resumed) throw new Error("The CORS-enabled stream could not play");
    return true;
  } catch {
    disconnectGraph();
    const direct = replaceMusicElement(false);
    if (direct) void resumeAfterReplace(direct, wasPlaying, position);
    return false;
  }
}

/** Restore the normal media element and bypass the equalizer graph. */
export function disableAudioProcessing() {
  const old = musicElement();
  if (!old) {
    disconnectGraph();
    return;
  }
  const wasPlaying = !old.paused;
  const position = old.currentTime || 0;
  disconnectGraph();
  const fresh = replaceMusicElement(false);
  if (fresh) void resumeAfterReplace(fresh, wasPlaying, position);
}
