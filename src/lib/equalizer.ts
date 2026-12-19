"use client";
import { musicElement } from "./keepalive";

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
const copySettings = (settings: EqSettings): EqSettings => ({ ...settings, bands: [...settings.bands] });

export function loadEqSettings(): EqSettings {
  if (typeof window === "undefined") return copySettings(DEFAULT_EQ_SETTINGS);
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<EqSettings> | null;
    if (!raw) return copySettings(DEFAULT_EQ_SETTINGS);
    const bands = Array.isArray(raw.bands) && raw.bands.length === EQ_BANDS.length
      ? raw.bands.map((n) => clamp(Number(n) || 0, -12, 12))
      : [...DEFAULT_EQ_SETTINGS.bands];
    return {
      bands,
      preamp: clamp(Number(raw.preamp) || 0, -6, 6),
      preset: typeof raw.preset === "string" ? raw.preset : "custom",
    };
  } catch {
    return copySettings(DEFAULT_EQ_SETTINGS);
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
let latest: EqSettings = copySettings(DEFAULT_EQ_SETTINGS);
let processing = false;

function audioContextClass() {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ?? null;
}

function getContext() {
  const AudioContextClass = audioContextClass();
  if (!AudioContextClass) return null;
  if (!context || context.state === "closed") context = new AudioContextClass();
  return context;
}

/** Build one reusable peaking-filter chain. The caller connects its input and output. */
function buildFilterChain(ctx: AudioContext, settings: EqSettings) {
  const nodes = EQ_BANDS.map((frequency, i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "peaking";
    filter.frequency.value = frequency;
    filter.Q.value = 1.1;
    filter.gain.value = clamp(settings.bands[i] ?? 0, -12, 12);
    return filter;
  });
  for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
  const gain = ctx.createGain();
  gain.gain.value = Math.pow(10, clamp(settings.preamp, -6, 6) / 20);
  nodes[nodes.length - 1].connect(gain);
  return { filters: nodes, output: gain };
}

function disconnectNodes() {
  try { source?.disconnect(); } catch {}
  for (const filter of filters) {
    try { filter.disconnect(); } catch {}
  }
  try { output?.disconnect(); } catch {}
}

function connectProcessedGraph() {
  if (!source || !filters.length || !output || !context) return;
  disconnectNodes();
  // disconnectNodes() also removes the links between filters. Rebuild the whole
  // chain rather than leaving only the first filter connected to the source.
  for (let i = 1; i < filters.length; i++) filters[i - 1].connect(filters[i]);
  filters[filters.length - 1].connect(output);
  source.connect(filters[0]);
  output.connect(context.destination);
}

function connectDirectGraph() {
  if (!source || !context) return;
  disconnectNodes();
  // A MediaElementSource remains the element's only audio route. Connecting it
  // directly bypasses the EQ without silencing the track or replacing the element.
  source.connect(context.destination);
}

export function applyEqSettings(settings: EqSettings) {
  latest = copySettings(settings);
  if (!context || !filters.length || !output) return;
  const now = context.currentTime;
  filters.forEach((filter, i) => filter.gain.setTargetAtTime(clamp(settings.bands[i] ?? 0, -12, 12), now, 0.035));
  output.gain.setTargetAtTime(Math.pow(10, clamp(settings.preamp, -6, 6) / 20), now, 0.035);
}

export function isAudioProcessingEnabled() {
  return processing && !!source && !!context && context.state !== "closed";
}

/** Call synchronously from a click so mobile browsers grant the later audio hand-over. */
export function primeAudioContext() {
  const ctx = getContext();
  if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
}

function processableElement(element: HTMLMediaElement) {
  const src = element.currentSrc || element.src;
  if (!src) return false;
  if (src.startsWith("blob:")) return true;
  try {
    // Cross-origin iframe audio cannot be captured at all. The activation flow
    // uses a same-origin proxy (or an hls.js blob), so do not claim processing
    // for an arbitrary remote element without verifying its CORS behavior.
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

async function attach(element: HTMLMediaElement) {
  const previousContext = context;
  const ctx = getContext();
  if (!ctx || !processableElement(element)) return false;
  if (previousContext !== ctx) {
    disconnectNodes();
    source = null;
    filters = [];
    output = null;
    attached = null;
    processing = false;
  }
  if (attached === element && source) {
    processing = true;
    connectProcessedGraph();
    applyEqSettings(latest);
    await ctx.resume();
    return ctx.state === "running";
  }

  // The player owns the current element; drop references to a replaced one.
  disconnectNodes();
  source = null;
  filters = [];
  output = null;
  attached = null;
  try {
    source = ctx.createMediaElementSource(element);
    const chain = buildFilterChain(ctx, latest);
    filters = chain.filters;
    output = chain.output;
    attached = element;
    processing = true;
    connectProcessedGraph();
    applyEqSettings(latest);
    await ctx.resume();
    return ctx.state === "running";
  } catch {
    processing = false;
    disconnectNodes();
    source = null;
    filters = [];
    output = null;
    attached = null;
    return false;
  }
}

/** Enable real Web Audio processing on the current same-origin/plain audio element. */
export async function enableAudioProcessing(settings: EqSettings): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const element = musicElement();
  if (!element) return false;
  latest = copySettings(settings);
  const ok = await attach(element);
  if (!ok) disableAudioProcessing();
  return ok;
}

/** Bypass the filters while keeping the media element and its current position. */
export function disableAudioProcessing() {
  processing = false;
  if (source && context) connectDirectGraph();
}

/**
 * Play a short, quiet noise burst through the same filter chain. This gives a useful
 * audible preview even when the current YouTube/SoundCloud iframe cannot be captured.
 */
export async function previewEqualizer(settings: EqSettings, seconds = 2): Promise<boolean> {
  const ctx = getContext();
  if (!ctx) return false;
  try {
    latest = copySettings(settings);
    await ctx.resume();
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      const fade = Math.min(1, i / (ctx.sampleRate * 0.04), (length - i) / (ctx.sampleRate * 0.04));
      data[i] = (white * 0.28 + brown * 2.4) * 0.12 * fade;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const chain = buildFilterChain(ctx, settings);
    const trim = ctx.createGain();
    trim.gain.value = 0.45;
    noise.connect(chain.filters[0]);
    chain.output.connect(trim);
    trim.connect(ctx.destination);
    noise.onended = () => {
      try { noise.disconnect(); } catch {}
      for (const filter of chain.filters) {
        try { filter.disconnect(); } catch {}
      }
      try { chain.output.disconnect(); } catch {}
      try { trim.disconnect(); } catch {}
    };
    noise.start();
    return ctx.state === "running";
  } catch {
    return false;
  }
}
