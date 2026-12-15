import { NextRequest } from "next/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { playlists, playlistTracks, tracks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { toDTO, upsertTrack } from "@/lib/tracks";

export const dynamic = "force-dynamic";

async function ownPlaylist(id: number, userId: number) {
  const [pl] = await db
    .select()
    .from(playlists)
    .where(and(eq(playlists.id, id), eq(playlists.userId, userId)))
    .limit(1);
  return pl ?? null;
}

const countOf = (playlistId: number) =>
  db
    .select({ n: sql<number>`count(*)::int` })
    .from(playlistTracks)
    .where(eq(playlistTracks.playlistId, playlistId))
    .then((r) => r[0]?.n ?? 0);

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  const pl = await ownPlaylist(id, user.id);
  if (!pl) return Response.json({ error: "not found" }, { status: 404 });
  const rows = await db
    .select({ t: tracks })
    .from(playlistTracks)
    .innerJoin(tracks, eq(tracks.id, playlistTracks.trackId))
    .where(eq(playlistTracks.playlistId, id))
    .orderBy(asc(playlistTracks.position));
  return Response.json({ playlist: pl, tracks: rows.map((r) => toDTO(r.t)) });
}

/** Rename. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  if (!(await ownPlaylist(id, user.id))) return Response.json({ error: "not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim().slice(0, 80);
  if (!name) return Response.json({ error: "Введите название плейлиста" }, { status: 400 });
  const [pl] = await db.update(playlists).set({ name }).where(eq(playlists.id, id)).returning();
  return Response.json({ ok: true, playlist: { id: pl.id, name: pl.name, cover: pl.cover, platform: pl.platform } });
}

/** Add a track to the playlist (the track is stored in the library if it is new). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  const pl = await ownPlaylist(id, user.id);
  if (!pl) return Response.json({ error: "not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const t = body?.track;
  if (!t?.ytId || !t?.title) return Response.json({ error: "bad request" }, { status: 400 });
  const row = await upsertTrack({
    ytId: String(t.ytId),
    title: String(t.title),
    artist: String(t.artist ?? ""),
    album: String(t.album ?? ""),
    cover: String(t.cover ?? ""),
    duration: Number(t.duration ?? 0),
    source: String(t.source ?? "web"),
    hasClip: t.hasClip === false ? false : true,
    bpm: Number(t.bpm ?? 0),
  });
  const existing = await db
    .select({ trackId: playlistTracks.trackId })
    .from(playlistTracks)
    .where(and(eq(playlistTracks.playlistId, id), eq(playlistTracks.trackId, row.id)))
    .limit(1);
  if (existing.length) return Response.json({ ok: true, already: true, count: await countOf(id) });
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${playlistTracks.position}), -1)::int` })
    .from(playlistTracks)
    .where(eq(playlistTracks.playlistId, id));
  await db.insert(playlistTracks).values({ playlistId: id, trackId: row.id, position: max + 1 });
  // a playlist without artwork takes the cover of its first track
  if (!pl.cover && row.cover) await db.update(playlists).set({ cover: row.cover }).where(eq(playlists.id, id));
  return Response.json({ ok: true, count: await countOf(id) });
}

/** DELETE ?trackId=… removes one track from the playlist; without it the whole playlist is deleted. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  if (!(await ownPlaylist(id, user.id))) return Response.json({ error: "not found" }, { status: 404 });
  const trackId = Number(req.nextUrl.searchParams.get("trackId"));
  if (Number.isInteger(trackId) && trackId > 0) {
    await db.delete(playlistTracks).where(and(eq(playlistTracks.playlistId, id), eq(playlistTracks.trackId, trackId)));
    return Response.json({ ok: true, count: await countOf(id) });
  }
  await db.delete(playlists).where(and(eq(playlists.id, id), eq(playlists.userId, user.id)));
  return Response.json({ ok: true });
}
