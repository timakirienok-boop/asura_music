import { NextRequest } from "next/server";
import { parseLrc, spreadPlain, type LyricLine } from "@/lib/lyrics";

export const dynamic = "force-dynamic";

// LRCLIB is a free, key-less lyrics database; it only asks for a User-Agent that identifies the app.
const UA = "AURA music player (https://github.com/timakirienok-boop/asura_music)";
const TTL = 3_600_000;

type Result = { found: boolean; synced: boolean; instrumental?: boolean; lines: LyricLine[] };
const cache = new Map<string, { data: Result; at: number }>();

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function lrclib(path: string): Promise<any | null> {
  try {
    const r = await fetch(`https://lrclib.net${path}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(9000) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** Best search hit: the same song by the same artist, synced if possible, closest in length. */
function pick(list: any[], artist: string, title: string, duration: number): any | null {
  const ti = norm(title);
  const aTok = norm(artist)
    .split(" ")
    .reduce((best, w) => (w.length >= 3 && w.length > best.length ? w : best), "");
  const alt = /(remix|live|cover|karaoke|instrumental)/;
  const scored = list
    .filter((r) => r && (r.syncedLyrics || r.plainLyrics || r.instrumental))
    .map((r) => {
      const ra = norm(String(r.artistName ?? ""));
      const rt = norm(String(r.trackName ?? ""));
      let s = 0;
      if (rt === ti) s += 5;
      else if (rt.includes(ti) || ti.includes(rt)) s += 2;
      if (aTok && (ra.includes(aTok) || rt.includes(aTok))) s += 4;
      if (r.syncedLyrics) s += 2;
      if (duration > 0) {
        const dd = Math.abs(Number(r.duration ?? 0) - duration);
        s += dd <= 3 ? 3 : dd <= 10 ? 2 : dd <= 25 ? 1 : -1;
      }
      if (alt.test(rt) && !alt.test(ti)) s -= 4;
      return { r, s };
    })
    .filter((x) => x.s >= 6)
    .sort((x, y) => y.s - x.s);
  return scored[0]?.r ?? null;
}

/**
 * Subtitles for a track: time-synced lyrics when they exist, otherwise plain lyrics spread
 * evenly over the track.
 * GET /api/lyrics?artist=…&title=…&duration=…
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const artist = (p.get("artist") ?? "").trim().slice(0, 120);
  const title = (p.get("title") ?? "").trim().slice(0, 200);
  const duration = Number(p.get("duration") ?? 0) || 0;
  if (!title) return Response.json({ found: false, synced: false, lines: [] }, { status: 400 });

  const key = `${artist}|${title}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return Response.json(hit.data);

  const q = `artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`;
  let rec = duration > 0 ? await lrclib(`/api/get?${q}&duration=${Math.round(duration)}`) : null;
  if (!rec) {
    const list = await lrclib(`/api/search?${q}`);
    rec = Array.isArray(list) ? pick(list, artist, title, duration) : null;
  }

  let data: Result = { found: false, synced: false, lines: [] };
  if (rec?.instrumental) data = { found: true, synced: false, instrumental: true, lines: [] };
  else if (rec?.syncedLyrics) {
    const lines = parseLrc(String(rec.syncedLyrics));
    if (lines.length) data = { found: true, synced: true, lines };
  }
  if (!data.found && rec?.plainLyrics) {
    const lines = spreadPlain(String(rec.plainLyrics), duration || Number(rec.duration ?? 0));
    if (lines.length) data = { found: true, synced: false, lines };
  }

  cache.set(key, { data, at: Date.now() });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return Response.json(data);
}
