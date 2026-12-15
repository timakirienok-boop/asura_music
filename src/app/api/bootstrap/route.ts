import { desc, eq, sql } from "drizzle-orm";
import { db, ensureSchema } from "@/db";
import { artists, likes, playlists, playlistTracks, tracks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSeed, toDTO } from "@/lib/tracks";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSchema();
  await ensureSeed();
  const user = await getCurrentUser();
  const [artistRows, trackRows] = await Promise.all([
    db.select().from(artists).orderBy(artists.id),
    db.select().from(tracks).where(eq(tracks.source, "catalog")).orderBy(tracks.id),
  ]);

  let likedYt: string[] = [];
  let myPlaylists: { id: number; name: string; cover: string; platform: string; count: number }[] = [];
  if (user) {
    likedYt = (
      await db.select({ y: tracks.ytId }).from(likes).innerJoin(tracks, eq(tracks.id, likes.trackId)).where(eq(likes.userId, user.id))
    ).map((r) => r.y);
    myPlaylists = await db
      .select({
        id: playlists.id,
        name: playlists.name,
        cover: playlists.cover,
        platform: playlists.platform,
        count: sql<number>`(select count(*)::int from ${playlistTracks} where ${playlistTracks.playlistId} = ${playlists.id})`,
      })
      .from(playlists)
      .where(eq(playlists.userId, user.id))
      .orderBy(desc(playlists.createdAt));
  }

  return Response.json({
    user,
    artists: artistRows,
    tracks: trackRows.map(toDTO),
    likedYt,
    playlists: myPlaylists,
  });
}
