import { NextRequest } from "next/server";
import { db } from "@/db";
import { playlists } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Create an empty playlist of your own. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim().slice(0, 80);
  if (!name) return Response.json({ error: "Введите название плейлиста" }, { status: 400 });
  const [pl] = await db
    .insert(playlists)
    .values({ userId: user.id, name, cover: "", platform: "manual" })
    .returning();
  return Response.json({ playlist: { id: pl.id, name: pl.name, cover: pl.cover, platform: pl.platform, count: 0 } });
}
