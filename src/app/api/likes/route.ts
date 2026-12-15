import { NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { likes, tracks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { toDTO, upsertTrack } from "@/lib/tracks";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const rows = await db
    .select({ t: tracks })
    .from(likes)
    .innerJoin(tracks, eq(tracks.id, likes.trackId))
    .where(eq(likes.userId, user.id))
    .orderBy(desc(likes.createdAt));
  return Response.json({ tracks: rows.map((r) => toDTO(r.t)) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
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
  });
  const existing = await db
    .select()
    .from(likes)
    .where(and(eq(likes.userId, user.id), eq(likes.trackId, row.id)))
    .limit(1);
  if (existing.length) {
    await db.delete(likes).where(and(eq(likes.userId, user.id), eq(likes.trackId, row.id)));
    return Response.json({ liked: false, id: row.id });
  }
  await db.insert(likes).values({ userId: user.id, trackId: row.id });
  return Response.json({ liked: true, id: row.id });
}
