import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { artists, tracks } from "@/db/schema";
// Statically imported (not read via fs at runtime): fs.readFileSync with a process.cwd()-relative
// path is invisible to Next.js's file tracing, so on Vercel the data file was silently missing from
// the serverless function bundle and seeding exited early with zero tracks and no error.
import catalogData from "@/data/catalog.json";

export type TrackDTO = {
  id?: number;
  ytId: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  duration: number;
  source: string;
  hasClip?: boolean;
  bpm?: number;
  scId?: string;
};

export type ArtistDTO = { id: number; name: string; slug: string; genre: string; image: string; aliases: string };

export function toDTO(r: typeof tracks.$inferSelect): TrackDTO {
  return {
    id: r.id,
    ytId: r.ytId,
    title: r.title,
    artist: r.artist,
    album: r.album,
    cover: r.cover,
    duration: r.duration,
    source: r.source,
    hasClip: r.hasClip,
    bpm: r.bpm || undefined,
    scId: r.scId || undefined,
  };
}

let seeding: Promise<void> | null = null;

type Catalog = {
  artists: { name: string; slug: string; genre: string; image: string; aliases: string[] }[];
  tracks: { ytId: string; title: string; artist: string; album: string; cover: string; duration: number; hasClip?: boolean; bpm?: number }[];
};

export function ensureSeed() {
  if (!seeding) {
    seeding = (async () => {
      const cat = catalogData as Catalog;
      const ids = cat.tracks.map((t) => t.ytId);
      // a catalogue video that was replaced by another one leaves the catalogue (likes and playlists keep it)
      if (ids.length >= 100) {
        await db.execute(
          sql`update ${tracks} set source = 'catalog-old' where ${tracks.source} = 'catalog' and ${tracks.ytId} not in (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`, `,
          )})`,
        );
      }
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(tracks).where(eq(tracks.source, "catalog"));
      // also re-run when an older DB has the tracks but not yet their detected tempos
      const expectedBpm = cat.tracks.filter((t) => t.bpm).length;
      if (n === cat.tracks.length) {
        const [{ withBpm }] = await db
          .select({ withBpm: sql<number>`count(*)::int` })
          .from(tracks)
          .where(sql`${tracks.source} = 'catalog' and ${tracks.bpm} > 0`);
        if (withBpm >= expectedBpm) return;
      }
      for (let i = 0; i < cat.artists.length; i += 50) {
        await db
          .insert(artists)
          .values(cat.artists.slice(i, i + 50).map((a) => ({ ...a, aliases: a.aliases.join(",") })))
          .onConflictDoUpdate({
            target: artists.slug,
            set: { name: sql`excluded.name`, image: sql`excluded.image`, genre: sql`excluded.genre`, aliases: sql`excluded.aliases` },
          });
      }
      for (let i = 0; i < cat.tracks.length; i += 100) {
        await db
          .insert(tracks)
          .values(cat.tracks.slice(i, i + 100).map((t) => ({ ...t, hasClip: t.hasClip ?? true, bpm: t.bpm ?? 0, source: "catalog" })))
          .onConflictDoUpdate({
            target: tracks.ytId,
            set: {
              title: sql`excluded.title`,
              album: sql`excluded.album`,
              cover: sql`excluded.cover`,
              duration: sql`excluded.duration`,
              hasClip: sql`excluded.has_clip`,
              bpm: sql`excluded.bpm`,
            },
          });
      }
    })().catch((e) => {
      seeding = null;
      console.error("[seed] failed", e);
    });
  }
  return seeding;
}

/** Insert (or find) a track by YouTube id. */
export async function upsertTrack(t: Omit<TrackDTO, "id">) {
  const inserted = await db
    .insert(tracks)
    .values({
      ytId: t.ytId,
      title: t.title.slice(0, 300),
      artist: t.artist.slice(0, 200),
      album: t.album ?? "",
      cover: t.cover ?? "",
      duration: Math.max(0, Math.round(t.duration || 0)),
      hasClip: t.hasClip ?? true,
      bpm: t.bpm ?? 0,
      scId: t.scId ?? null,
      source: t.source || "web",
    })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) return inserted[0];
  const [row] = await db.select().from(tracks).where(eq(tracks.ytId, t.ytId)).limit(1);
  // a track first seen without its SoundCloud origin gets it on the next import
  if (row && !row.scId && t.scId) {
    const [updated] = await db.update(tracks).set({ scId: t.scId }).where(eq(tracks.id, row.id)).returning();
    return updated ?? row;
  }
  return row;
}
