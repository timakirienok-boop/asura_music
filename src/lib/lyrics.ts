// Lyrics helpers shared by the API route and the subtitles panel.
// NOTE: only erasable TypeScript syntax is used so Node can run this file directly in tests.

export type LyricLine = { t: number; text: string }; // t = seconds from the start of the track

const TAG = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

/**
 * LRC → timed lines: "[mm:ss.xx] text". A line may carry several timestamps; metadata tags
 * ([ar:…], [ti:…], [offset:…]) and blank lines are skipped.
 */
export function parseLrc(src: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of src.split(/\r?\n/)) {
    TAG.lastIndex = 0;
    const stamps = [...raw.matchAll(TAG)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    if (!text) continue;
    for (const m of stamps) {
      const frac = m[3] ? Number(`0.${m[3]}`) : 0;
      out.push({ t: Number(m[1]) * 60 + Number(m[2]) + frac, text });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Plain lyrics → lines spread evenly over the track (approximate sync, so they still "run"). */
export function spreadPlain(src: string, duration: number): LyricLine[] {
  const rows = src
    .split(/\r?\n/)
    .map((l) => l.replace(/\[[^\]]*\]/g, "").trim())
    .filter(Boolean);
  if (!rows.length) return [];
  const total = duration > 20 ? duration : Math.max(60, rows.length * 4);
  return rows.map((text, i) => ({ t: Math.round(((i * total) / rows.length) * 100) / 100, text }));
}

/** Index of the line that should be highlighted at `time` (-1 before the first line). */
export function activeLine(lines: LyricLine[], time: number): number {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].t <= time + 0.15) idx = i;
    else break;
  }
  return idx;
}
