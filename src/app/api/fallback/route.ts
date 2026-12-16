import { NextRequest } from "next/server";
import { norm } from "@/lib/importers";
import { isEmbeddable, searchYouTube, type YTResult } from "@/lib/youtube";

export const dynamic = "force-dynamic";

// other takes / compilations — not the song itself (lyrics and "audio only" uploads are the song)
const BAD = /(reaction|react|type beat|slowed|sped up|speed up|nightcore|remix|cover|karaoke|instrumental|8d|bass boosted|1 hour|10 hours|mix|playlist|compilation|interview|full album|tiktok|shorts|#shorts|snippet|leak|\blive\b)/i;

/**
 * True when an upload title is exactly this song: "Talk", "Yeat - Talk (Lyrics)", "Talk by Yeat"…
 * — not "No morë talk" or "Talk 2 God", which only share a word.
 */
function isThisSong(uploadTitle: string, artist: string, title: string) {
  const c = norm(
    uploadTitle
      .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
      .replace(/\b(feat|ft|prod|produced by)\.?\s.*$/i, " ")
      .replace(/^\d+\s*[.\-]\s*/, " ")
      .replace(/\b(official (audio|video|music video|visualizer|lyric video)|audio|video|lyrics|lyric|hd|hq|4k|explicit|remaster(ed)?|clean|version|by)\b/gi, " "),
  );
  const ti = norm(title);
  const a = norm(artist);
  const aTok = a.split(" ").reduce((best, w) => (w.length >= 3 && w.length > best.length ? w : best), "");
  if (c === ti) return true;
  for (const pre of [a, aTok]) {
    if (pre && (c === `${pre} ${ti}` || c === `${ti} ${pre}`)) return true;
  }
  return false;
}

/**
 * Finds alternative, embeddable YouTube versions of a track whose clip is unavailable, best
 * first: official audio, then lyric videos and re-uploads from other channels. The player tries
 * them one by one in cover mode (audio + album artwork, no video) — an upload blocked for the
 * listener must not hide the next one.
 * GET /api/fallback?artist=...&title=...&exclude=<broken ytId>
 */
export async function GET(req: NextRequest) {
  const artist = (req.nextUrl.searchParams.get("artist") ?? "").trim().slice(0, 100);
  const title = (req.nextUrl.searchParams.get("title") ?? "").trim().slice(0, 150);
  const exclude = (req.nextUrl.searchParams.get("exclude") ?? "").trim();
  if (!artist || !title) return Response.json({ candidates: [], ytId: null }, { status: 400 });

  const artistTok = norm(artist).split(" ").filter(Boolean)[0] ?? "";
  const titleWords = norm(title).split(" ").filter((w) => w.length > 1);
  const seen = new Set(exclude.split(",").filter(Boolean));
  const ranked: { r: YTResult; s: number }[] = [];

  for (const q of [`${artist} ${title} official audio`, `${artist} ${title}`, `${artist} ${title} lyrics`]) {
    let res: YTResult[];
    try {
      res = await searchYouTube(q, 14);
    } catch {
      continue;
    }
    for (const r of res) {
      if (seen.has(r.ytId) || r.duration < 60 || r.duration > 600 || BAD.test(r.title) || !isThisSong(r.title, artist, title)) continue;
      seen.add(r.ytId);
      const hay = norm(r.title + " " + r.channel);
      const hit = titleWords.length ? titleWords.filter((w) => hay.includes(w)).length / titleWords.length : 0;
      let s = hit * 5;
      if (artistTok && ` ${hay} `.includes(` ${artistTok} `)) s += 3;
      if (/-\s*Topic$/i.test(r.channel)) s += 3; // official audio channel — exactly what cover mode needs
      if (/official audio/i.test(r.title)) s += 2;
      if (/official/i.test(r.title)) s += 1;
      if (hit >= 0.5 && s > 3) ranked.push({ r, s });
    }
  }
  ranked.sort((a, b) => b.s - a.s);

  // at most two uploads per channel, so one blocked label does not fill the whole list
  const perChannel = new Map<string, number>();
  const shortlist = ranked
    .filter(({ r }) => {
      const n = (perChannel.get(r.channel) ?? 0) + 1;
      perChannel.set(r.channel, n);
      return n <= 2;
    })
    .slice(0, 10);
  const flags = await Promise.all(shortlist.map((c) => isEmbeddable(c.r.ytId)));
  const candidates = shortlist
    .filter((_, i) => flags[i])
    .slice(0, 5)
    .map((c) => ({ ytId: c.r.ytId, duration: c.r.duration }));
  return Response.json({ candidates, ytId: candidates[0]?.ytId ?? null, duration: candidates[0]?.duration ?? 0 });
}
