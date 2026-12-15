import { NextRequest } from "next/server";
import { and, ilike, or, sql } from "drizzle-orm";
import { db, ensureSchema } from "@/db";
import { artists, tracks } from "@/db/schema";
import { ensureSeed, toDTO, type TrackDTO } from "@/lib/tracks";
import { norm, ytToTrack } from "@/lib/importers";
import { searchYouTube } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const BAD = /(reaction|type beat|slowed|sped up|nightcore|karaoke|instrumental|8d|bass boosted|1 hour|10 hours|compilation|interview|full album|#shorts)/i;

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ tracks: [], artists: [], web: [] });
  await ensureSchema();
  await ensureSeed();

  const words = q.split(/\s+/).filter(Boolean).slice(0, 5);
  const trackWhere = and(
    ...words.map((w) =>
      or(ilike(tracks.title, `%${w}%`), ilike(tracks.artist, `%${w}%`), ilike(tracks.album, `%${w}%`)),
    ),
  );

  const [localTracks, localArtists, webRaw] = await Promise.all([
    db
      .select()
      .from(tracks)
      .where(trackWhere)
      .orderBy(sql`case when ${tracks.source} = 'catalog' then 0 else 1 end`, tracks.id)
      .limit(12),
    db
      .select()
      .from(artists)
      .where(or(ilike(artists.name, `%${q}%`), ilike(artists.aliases, `%${q}%`), ...words.filter((w) => w.length > 2).map((w) => ilike(artists.name, `%${w}%`))))
      .limit(8),
    searchYouTube(q, 16).catch(() => []),
  ]);

  const have = new Set(localTracks.map((t) => t.ytId));
  const web: TrackDTO[] = webRaw
    .filter((r) => r.duration >= 90 && r.duration <= 600 && !BAD.test(r.title) && !have.has(r.ytId))
    .slice(0, 10)
    .map((r) => ytToTrack(r, "web"));

  // Exact artist name first
  const nq = norm(q);
  localArtists.sort((a, b) => Number(norm(b.name) === nq) - Number(norm(a.name) === nq));

  return Response.json({ tracks: localTracks.map(toDTO), artists: localArtists, web });
}
