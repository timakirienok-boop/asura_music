import { NextRequest } from "next/server";
import { norm } from "@/lib/importers";
import { isEmbeddable, searchYouTube } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const BAD = /(reaction|react|type beat|slowed|sped up|speed up|nightcore|remix|cover|karaoke|instrumental|8d|bass boosted|1 hour|10 hours|mix|playlist|compilation|interview|full album|tiktok|shorts|#shorts|snippet|leak|текст|lyric)/i;

/**
 * Finds an alternative, embeddable YouTube version of a track whose clip is unavailable.
 * The player then plays that version in cover mode (audio + album artwork, no video).
 * GET /api/fallback?artist=...&title=...&exclude=<broken ytId>
 */
export async function GET(req: NextRequest) {
  const artist = (req.nextUrl.searchParams.get("artist") ?? "").trim().slice(0, 100);
  const title = (req.nextUrl.searchParams.get("title") ?? "").trim().slice(0, 150);
  const exclude = (req.nextUrl.searchParams.get("exclude") ?? "").trim();
  if (!artist || !title) return Response.json({ ytId: null }, { status: 400 });

  const artistTok = norm(artist).split(" ").filter(Boolean)[0] ?? "";
  const titleWords = norm(title).split(" ").filter((w) => w.length > 1);

  const queries = [`${artist} ${title} official audio`, `${artist} ${title}`];
  for (const q of queries) {
    let res;
    try {
      res = await searchYouTube(q, 12);
    } catch {
      continue;
    }
    const ranked = res
      .filter((r) => r.ytId !== exclude && r.duration >= 60 && r.duration <= 600 && !BAD.test(r.title))
      .map((r) => {
        const hay = norm(r.title + " " + r.channel);
        const hit = titleWords.length ? titleWords.filter((w) => hay.includes(w)).length / titleWords.length : 0;
        let s = hit * 5;
        if (artistTok && ` ${hay} `.includes(` ${artistTok} `)) s += 3;
        if (/-\s*Topic$/i.test(r.channel)) s += 3; // official audio channel — exactly what cover mode needs
        if (/official audio/i.test(r.title)) s += 2;
        if (/official/i.test(r.title)) s += 1;
        return { r, s, hit };
      })
      .filter((x) => x.hit >= 0.5 && x.s > 3)
      .sort((a, b) => b.s - a.s);
    for (const c of ranked.slice(0, 3)) {
      if (await isEmbeddable(c.r.ytId)) {
        return Response.json({ ytId: c.r.ytId, duration: c.r.duration });
      }
    }
  }
  return Response.json({ ytId: null }, { status: 404 });
}
