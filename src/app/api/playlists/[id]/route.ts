import { NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { playlists, playlistTracks, tracks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { toDTO } from "@/lib/tracks";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  const [pl] = await db.select().from(playlists).where(and(eq(playlists.id, id), eq(playlists.userId, user.id))).limit(1);
  if (!pl) return Response.json({ error: "not found" }, { status: 404 });
  const rows = await db
    .select({ t: tracks })
    .from(playlistTracks)
    .innerJoin(tracks, eq(tracks.id, playlistTracks.trackId))
    .where(eq(playlistTracks.playlistId, id))
    .orderBy(asc(playlistTracks.position));
  return Response.json({ playlist: pl, tracks: rows.map((r) => toDTO(r.t)) });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  await db.delete(playlists).where(and(eq(playlists.id, id), eq(playlists.userId, user.id)));
  return Response.json({ ok: true });
}
