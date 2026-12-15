import type { Track } from "./types";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Tempo used for the beat-synced glow/notes.
 * Prefers the track's real detected BPM (see scripts/detect-bpm.mjs), normalised into
 * the 70–172 heartland (doubling/halving keeps every pulse exactly on the beat grid).
 * Tracks without a detected tempo fall back to a stable per-track estimate.
 */
export function tempoFor(t: Pick<Track, "bpm" | "ytId"> | null | undefined): number {
  if (!t) return 120;
  let bpm = t.bpm && t.bpm >= 40 && t.bpm <= 220 ? t.bpm : 96 + (hash(t.ytId) % 45); // 96–140 fallback
  while (bpm < 70) bpm *= 2;
  while (bpm > 172) bpm /= 2;
  return Math.round(bpm);
}
