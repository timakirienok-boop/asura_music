import { NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { playlists, playlistTracks, tracks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { readSource, resolveItem, type Meta } from "@/lib/importers";
import { toDTO, upsertTrack, type TrackDTO } from "@/lib/tracks";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

const MAX_ITEMS = 60;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Войдите в аккаунт, чтобы переносить музыку" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const url = String(body?.url ?? "");

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        send({ type: "status", message: "Читаю ссылку…" });
        const src = await readSource(url);
        const items = src.items.filter((i) => i.title).slice(0, MAX_ITEMS);
        if (!items.length) throw new Error("В ссылке не нашлось треков");
        send({ type: "meta", name: src.name, platform: src.platform, cover: src.cover, total: items.length });

        const results: (TrackDTO | null)[] = new Array(items.length).fill(null);
        let done = 0;
        let cursor = 0;

        const worker = async () => {
          while (cursor < items.length) {
            const i = cursor++;
            const m: Meta = items[i];
            let found: TrackDTO | null = null;
            try {
              // reuse tracks that already exist in our library (same artist + title)
              const [hit] = await db
                .select()
                .from(tracks)
                .where(sql`lower(${tracks.title}) = lower(${m.title}) and lower(${tracks.artist}) like lower(${"%" + m.artist.split(",")[0].trim() + "%"})`)
                .limit(1);
              if (hit) {
                found = toDTO(hit);
                if (!hit.scId && m.scId) {
                  await db.update(tracks).set({ scId: m.scId }).where(eq(tracks.id, hit.id));
                  found = { ...found, scId: m.scId };
                }
              } else {
                const r = await resolveItem(m, src.platform);
                if (r) {
                  const row = await upsertTrack(r);
                  found = toDTO(row);
                }
              }
            } catch (e) {
              console.error("[import] item failed", m.title, e);
            }
            results[i] = found;
            done++;
            send({ type: "progress", done, total: items.length, title: m.title, artist: m.artist, ok: !!found, track: found });
          }
        };
        await Promise.all(Array.from({ length: 4 }, worker));

        const ok = results.filter(Boolean) as TrackDTO[];
        if (!ok.length) throw new Error("Не удалось найти ни одного трека для воспроизведения");

        const [pl] = await db
          .insert(playlists)
          .values({
            userId: user.id,
            name: src.name.slice(0, 120),
            cover: src.cover || ok[0].cover,
            platform: src.platform,
            sourceUrl: url.slice(0, 500),
          })
          .returning();
        await db.insert(playlistTracks).values(ok.map((t, position) => ({ playlistId: pl.id, trackId: t.id!, position })));
        send({
          type: "done",
          playlist: { id: pl.id, name: pl.name, cover: pl.cover, platform: pl.platform, count: ok.length },
          tracks: ok,
          missed: items.length - ok.length,
        });
      } catch (e) {
        send({ type: "error", message: e instanceof Error ? e.message : "Не удалось импортировать" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
