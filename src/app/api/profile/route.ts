import { NextRequest } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db, ensureSchema } from "@/db";
import { likes, playlists, playlistTracks, tracks, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { toDTO, type TrackDTO } from "@/lib/tracks";

export const dynamic = "force-dynamic";

/** Everything the profile ("cabinet") shows: account, own playlists, liked tracks, added tracks. */
export async function GET() {
  await ensureSchema();
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const [me] = await db
    .select({ id: users.id, email: users.email, name: users.name, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  const [myPlaylists, likedRows, playlistRows] = await Promise.all([
    db
      .select({
        id: playlists.id,
        name: playlists.name,
        cover: playlists.cover,
        platform: playlists.platform,
        count: sql<number>`(select count(*)::int from ${playlistTracks} where ${playlistTracks.playlistId} = ${playlists.id})`,
      })
      .from(playlists)
      .where(eq(playlists.userId, user.id))
      .orderBy(desc(playlists.createdAt)),
    db
      .select({ t: tracks })
      .from(likes)
      .innerJoin(tracks, eq(tracks.id, likes.trackId))
      .where(eq(likes.userId, user.id))
      .orderBy(desc(likes.createdAt)),
    db
      .select({ playlistId: playlistTracks.playlistId, position: playlistTracks.position, t: tracks })
      .from(playlistTracks)
      .innerJoin(playlists, eq(playlists.id, playlistTracks.playlistId))
      .innerJoin(tracks, eq(tracks.id, playlistTracks.trackId))
      .where(eq(playlists.userId, user.id))
      .orderBy(playlistTracks.position),
  ]);

  // "Added" = tracks the user brought in themselves: everything in their playlists
  // plus non-catalogue tracks they liked (found through search / import).
  const added = new Map<number, TrackDTO>();
  for (const p of myPlaylists) {
    for (const r of playlistRows) if (r.playlistId === p.id) added.set(r.t.id, toDTO(r.t));
  }
  for (const r of likedRows) if (r.t.source !== "catalog") added.set(r.t.id, toDTO(r.t));

  return Response.json({
    user: me ?? { id: user.id, email: user.email, name: user.name, createdAt: null },
    playlists: myPlaylists,
    liked: likedRows.map((r) => toDTO(r.t)),
    added: [...added.values()],
  });
}

/** Rename the account. */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim().slice(0, 40);
  if (name.length < 2) return Response.json({ error: "Имя — от 2 до 40 символов" }, { status: 400 });
  const [u] = await db
    .update(users)
    .set({ name })
    .where(eq(users.id, user.id))
    .returning({ id: users.id, email: users.email, name: users.name });
  return Response.json({ ok: true, user: u });
}
