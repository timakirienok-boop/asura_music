// Per-track accent colours: dominant vivid hue of the cover (fallback: curated palette).

export type Accent = { h: number; h2: number };

/** Hand-picked vivid palettes — every track lands on a distinct, saturated pair (no grey / muddy green). */
const PALETTE: Accent[] = [
  { h: 330, h2: 20 }, // pink → orange
  { h: 285, h2: 330 }, // violet → magenta
  { h: 195, h2: 265 }, // cyan → indigo
  { h: 15, h2: 45 }, // red-orange → amber
  { h: 150, h2: 190 }, // emerald → teal
  { h: 255, h2: 310 }, // blue → purple
  { h: 345, h2: 290 }, // rose → violet
  { h: 50, h2: 10 }, // gold → red
  { h: 175, h2: 215 }, // aqua → azure
  { h: 95, h2: 150 }, // lime → green
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function paletteFor(seed: string): Accent {
  return PALETTE[hash(seed) % PALETTE.length];
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return { h, s, l };
}

const cache = new Map<string, Accent>();

/** Reads the cover through our same-origin proxy and returns its dominant saturated hue + a companion hue. */
export async function accentFromCover(src: string, seed: string): Promise<Accent> {
  const key = src || seed;
  const hit = cache.get(key);
  if (hit) return hit;
  const fallback = paletteFor(seed);
  if (!src) return fallback;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("img"));
      img.src = `/api/cover?u=${encodeURIComponent(src)}`;
      setTimeout(() => rej(new Error("timeout")), 4000);
    });
    const c = document.createElement("canvas");
    c.width = c.height = 40;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, 40, 40);
    const px = ctx.getImageData(0, 0, 40, 40).data;
    // weighted hue histogram (36 buckets), weight = saturation * lightness-balance
    const bins = new Array(36).fill(0);
    for (let i = 0; i < px.length; i += 4) {
      const { h, s, l } = rgbToHsl(px[i], px[i + 1], px[i + 2]);
      if (s < 0.25 || l < 0.12 || l > 0.92) continue;
      bins[Math.floor(h / 10) % 36] += s * (1 - Math.abs(l - 0.5));
    }
    const total = bins.reduce((a, b) => a + b, 0);
    if (total < 2) throw new Error("grey cover");
    let best = 0;
    for (let i = 1; i < 36; i++) if (bins[i] > bins[best]) best = i;
    const h = best * 10 + 5;
    // second hue: strongest bucket at least 40° away, otherwise shift
    let second = -1;
    for (let i = 0; i < 36; i++) {
      const dist = Math.min(Math.abs(i - best), 36 - Math.abs(i - best));
      if (dist >= 4 && (second < 0 || bins[i] > bins[second])) second = i;
    }
    const h2 = second >= 0 && bins[second] > total * 0.06 ? second * 10 + 5 : (h + 50) % 360;
    const out = { h, h2 };
    cache.set(key, out);
    return out;
  } catch {
    cache.set(key, fallback);
    return fallback;
  }
}
