import { NextRequest } from "next/server";
import { scRank, scSearch, scStreamUrl, scStreams, type ScTrack } from "@/lib/soundcloud";

export const dynamic = "force-dynamic";

type Found = { url: string; format: "mp3" | "hls"; duration: number };

// SoundCloud stream links are short-lived (cached for 2.5 min, per server instance);
// which SoundCloud track a catalogue track maps to is remembered for an hour.
const urlCache = new Map<string, { found: Found | null; at: number }>();
const trackCache = new Map<string, { id: number | null; at: number }>();
const URL_TTL = 150_000;
const TRACK_TTL = 3_600_000;

async function streamFor(id: number): Promise<Found | null> {
  const s = await scStreams(id);
  if (!s) return null;
  // plain MP3 plays in every browser; AAC over HLS is native in Safari / iOS only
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

function remember(ytId: string, found: Found | null, trackId: number | null) {
  urlCache.set(ytId, { found, at: Date.now() });
  if (trackId !== null || !trackCache.has(ytId)) trackCache.set(ytId, { id: trackId, at: Date.now() });
  if (urlCache.size > 500) urlCache.delete(urlCache.keys().next().value!);
  if (trackCache.size > 1000) trackCache.delete(trackCache.keys().next().value!);
  return Response.json(found ? { url: found.url, format: found.format, duration: found.duration } : { url: null, format: null, duration: 0 });
}

/**
 * Background audio for the hybrid player: returns a direct audio stream for the track.
 * 1) the original SoundCloud track when the track was imported from SoundCloud (scId);
 * 2) otherwise a search on SoundCloud — official uploads are often DRM-protected, so the
 *    first few candidates are tried in turn until one has a playable stream.
 * GET /api/audio?ytId=…&artist=…&title=…&duration=…[&scId=…]
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const ytId = (p.get("ytId") ?? "").trim().slice(0, 40);
  const artist = (p.get("artist") ?? "").trim().slice(0, 120);
  const title = (p.get("title") ?? "").trim().slice(0, 200);
  const duration = Number(p.get("duration") ?? 0) || 0;
  const scId = (p.get("scId") ?? "").trim();
  if (!title) return Response.json({ url: null, error: "bad request" }, { status: 400 });

  const hit = urlCache.get(ytId);
  if (hit && Date.now() - hit.at < URL_TTL) return Response.json(hit.found ? { ...hit.found, cached: true } : { url: null, cached: true });

  try {
    if (/^\d{1,12}$/.test(scId)) {
      const direct = await streamFor(Number(scId));
      if (direct) return remember(ytId, direct, Number(scId));
    }
    const known = trackCache.get(ytId);
    if (known && known.id && Date.now() - known.at < TRACK_TTL) {
      const again = await streamFor(known.id);
      if (again) return remember(ytId, again, known.id);
    }
    const clean = title.replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").trim() || title;
    const seen = new Set<number>();
    const ranked: ScTrack[] = [];
    for (const q of [`${artist} ${clean}`, `${clean} ${artist}`]) {
      for (const c of scRank(await scSearch(q, 12), artist, clean, duration)) {
        if (!seen.has(c.id)) {
          seen.add(c.id);
          ranked.push(c);
        }
      }
    }
    for (const c of ranked.slice(0, 5)) {
      const found = await streamFor(c.id);
      if (found) return remember(ytId, found, c.id);
    }
    return remember(ytId, null, null);
  } catch (e) {
    console.error("[audio] lookup failed", e);
    return Response.json({ url: null }, { status: 502 });
  }
}
