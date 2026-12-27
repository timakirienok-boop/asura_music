"use client";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import type { Track } from "@/lib/types";
import { Cover } from "./ui";

const MAX = 7; // odd window → exactly one album sits in the light

type Album = { key: string; title: string; cover: string; tracks: Track[] };

const albumKey = (t: Track) => (t.album || "").trim() || `single:${t.ytId}`;

/**
 * The glass cover flow of the reference desktop player: the artist's albums fanned out in
 * perspective, the album you are hearing in the middle. Click a neighbour and it starts playing.
 */
export default function CoverFlow() {
  const current = useStore((s) => s.current);
  const catalog = useStore((s) => s.catalog);
  const play = useStore((s) => s.play);
  const lyricsOpen = useStore((s) => s.lyricsOpen);

  const albums = useMemo<Album[]>(() => {
    if (!current) return [];
    const byAlbum = new Map<string, Album>();
    for (const t of catalog) {
      if (t.artist !== current.artist) continue;
      const key = albumKey(t);
      const hit = byAlbum.get(key);
      if (hit) hit.tracks.push(t);
      else byAlbum.set(key, { key, title: (t.album || "").trim() || t.title, cover: t.cover, tracks: [t] });
    }
    const all = [...byAlbum.values()];
    if (all.length < 3) return [];
    const at = Math.max(0, all.findIndex((a) => a.key === albumKey(current)));
    // a symmetric window around the playing album so the flow never jumps on a track change
    const half = Math.floor(MAX / 2);
    const out: Album[] = [];
    for (let d = -half; d <= half; d++) {
      const a = all[at + d];
      if (a) out.push(a);
    }
    return out;
  }, [catalog, current]);

  // the subtitles overlay owns the lower half of the screen — the flow steps aside
  if (!current || albums.length < 3 || lyricsOpen) return null;
  const mid = (albums.length - 1) / 2;

  return (
    <div className="cover-flow" aria-label={`Альбомы ${current.artist}`}>
      {albums.map((album, i) => {
        const d = i - mid;
        const abs = Math.abs(d);
        const active = abs < 0.5;
        return (
          <button
            key={album.key}
            type="button"
            className={`cover-flow-item${active ? " is-active" : ""}`}
            style={{
              transform: `translate(-50%, -50%) translateX(${d * 98}px) translateZ(${-Math.round(abs) * 54}px) rotateY(${d * -26}deg) scale(${1 - abs * 0.08})`,
              zIndex: 20 - Math.round(abs),
              opacity: 1 - abs * 0.2,
            }}
            onClick={() => {
              if (!active) play(album.tracks, 0);
            }}
            aria-label={active ? `${album.title} — играет` : `Играть ${album.title}`}
            tabIndex={active ? -1 : 0}
          >
            <Cover src={album.cover} seed={album.title} className="h-full w-full" rounded="rounded-[14px]" />
            <span className="cover-flow-label">{album.title}</span>
          </button>
        );
      })}
    </div>
  );
}
