import { NextRequest } from "next/server";
import { localHlsUrl, localMp3Url } from "@/lib/audioProxy";
import { scRank, scSearch, scStreamUrl, scStreams, type ScStreams } from "@/lib/soundcloud";

export const dynamic = "force-dynamic";

type Found = { url: string; format: "mp3" | "hls"; duration: number; scUrl: string };
type Cached = { found: Found | null; at: number; trackId: number | null };

// SoundCloud stream links are short-lived (cached for 2.5 min, per server instance);
// which SoundCloud track a catalogue track maps to is remembered for an hour.
const urlCache = new Map<string, Cached>();
const trackCache = new Map<string, { id: number | null; at: number }>();
const URL_TTL = 150_000;
const TRACK_TTL = 3_600_000;

/** Plain streams of a SoundCloud track: MP3 (every browser) or AAC over HLS (Safari / iOS). */
async function plainOf(s: ScStreams | null): Promise<Omit<Found, "scUrl"> | null> {
  if (!s) return null;
  if (s.progressive) {
    const url = await scStreamUrl(s.progressive);
    if (url) return { url, format: "mp3", duration: s.duration };
  }
  if (s.hls) {
    const url = await scStreamUrl(s.hls);
    if (url) return { url, format: "hls", duration: s.duration };
  }
  return null;
}
const streamFor = async (id: number) => plainOf(await scStreams(id));

function withEqProxy(found: Found, trackId: number | null, eq: boolean): Found {
  if (!eq || !found.url || !trackId) return found;
  return { ...found, url: found.format === "hls" ? localHlsUrl(trackId) : localMp3Url(trackId) };
}

function respond(found: Found | null, trackId: number | null, eq: boolean, cached = false) {
  const value = found
    ? withEqProxy(found, trackId, eq)
    : { url: null, format: null, duration: 0, scUrl: null };
  return Response.json({ ...value, ...(cached ? { cached: true } : {}) });
}

function remember(ytId: string, found: Found | null, trackId: number | null, eq: boolean) {
  // Always cache the upstream URL; only the response is rewritten for EQ requests.
  urlCache.set(ytId, { found, at: Date.now(), trackId });
  if (trackId !== null || !trackCache.has(ytId)) trackCache.set(ytId, { id: trackId, at: Date.now() });
  if (urlCache.size > 500) urlCache.delete(urlCache.keys().next().value!);
  if (trackCache.size > 1000) trackCache.delete(trackCache.keys().next().value!);
  return respond(found, trackId, eq);
}

/**
 * Audio sources for a track whose clip cannot play:
 *  - url + format: a plain stream (played through <audio>, also in the background);
 *  - scUrl: the track's page on SoundCloud — the official embed plays it even when the audio
 *    is DRM-protected, which no plain stream can.
 * The original SoundCloud track is used when the track was imported from there (scId);
 * otherwise SoundCloud is searched (official uploads are often DRM-protected, so the first
 * few candidates are tried in turn until one has a plain stream).
 * GET /api/audio?ytId=…&artist=…&title=…&duration=…[&scId=…][&eq=1]
 * eq=1 returns a same-origin MP3/HLS URL suitable for Web Audio processing.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const ytId = (p.get("ytId") ?? "").trim().slice(0, 40);
  const artist = (p.get("artist") ?? "").trim().slice(0, 120);
  const title = (p.get("title") ?? "").trim().slice(0, 200);
  const duration = Number(p.get("duration") ?? 0) || 0;
  const scId = (p.get("scId") ?? "").trim();
  const eq = p.get("eq") === "1";
  if (!title) return Response.json({ url: null, scUrl: null, error: "bad request" }, { status: 400 });

  const hit = urlCache.get(ytId);
  if (hit && Date.now() - hit.at < URL_TTL) return respond(hit.found, hit.trackId, eq, true);

  try {
    if (/^\d{1,12}$/.test(scId)) {
      const s = await scStreams(Number(scId));
      const direct = await plainOf(s);
      if (direct) return remember(ytId, { ...direct, scUrl: s?.permalink || "" }, Number(scId), eq);
      if (s?.permalink) return remember(ytId, { url: "", format: "mp3", duration: s.duration, scUrl: s.permalink }, Number(scId), eq);
    }
    const known = trackCache.get(ytId);
    if (known?.id && Date.now() - known.at < TRACK_TTL) {
      const s = await scStreams(known.id);
      const again = await plainOf(s);
      if (again) return remember(ytId, { ...again, scUrl: s?.permalink || "" }, known.id, eq);
    }
    const clean = title.replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").trim() || title;
    const seen = new Set<number>();
    const ranked = [];
    for (const q of [`${artist} ${clean}`, `${clean} ${artist}`]) {
      for (const c of scRank(await scSearch(q, 12), artist, clean, duration)) {
        if (!seen.has(c.id)) {
          seen.add(c.id);
          ranked.push(c);
        }
      }
    }
    // the best match (official first) — the embed plays it even when its audio is DRM-protected
    let best: { id: number; url: string; duration: number } | null = null;
    for (const c of ranked.slice(0, 5)) {
      if (!best && c.url) best = { id: c.id, url: c.url, duration: c.duration };
      const plain = await streamFor(c.id);
      if (plain) return remember(ytId, { ...plain, scUrl: best?.url || c.url }, c.id, eq);
    }
    // nothing plain, but the song is on SoundCloud → the official embed can play it
    if (best) return remember(ytId, { url: "", format: "mp3", duration: best.duration, scUrl: best.url }, best.id, eq);
    return remember(ytId, null, null, eq);
  } catch (e) {
    console.error("[audio] lookup failed", e);
    return Response.json({ url: null, scUrl: null }, { status: 502 });
  }
}
