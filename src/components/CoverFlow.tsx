"use client";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import type { Track } from "@/lib/types";
import { Cover } from "./ui";
import { tempoFor } from "@/lib/tempo";

type Album = { key: string; title: string; sub: string; cover: string; tracks: Track[] };

const albumKey = (t: Track) => (t.album || "").trim() || `single:${t.ytId}`;

/**
 * The glass cover flow of the reference desktop player: the artist's albums fanned out in
 * perspective, the album you are hearing straight in the middle, pagination dots underneath.
 */
export default function CoverFlow() {
  const current = useStore((s) => s.current);
  const catalog = useStore((s) => s.catalog);
  const play = useStore((s) => s.play);
  const lyricsOpen = useStore((s) => s.lyricsOpen);
  const streamMode = useStore((s) => s.streamMode);
  const streamKind = useStore((s) => s.streamKind);
  const coverOnly = useStore((s) => s.coverOnly);
  const [fan, setFan] = useState<{ key: string; offset: number }>({ key: "", offset: 0 });

  const albums = useMemo<Album[]>(() => {
    if (!current) return [];
    const byAlbum = new Map<string, Album>();
    for (const t of catalog) {
      if (t.artist !== current.artist) continue;
      const key = albumKey(t);
      const hit = byAlbum.get(key);
      if (hit) hit.tracks.push(t);
      else
        byAlbum.set(key, {
          key,
          title: (t.album || "").trim() || t.title,
          sub: t.artist,
          cover: t.cover,
          tracks: [t],
        });
    }
    const all = [...byAlbum.values()];
    const here = albumKey(current);
    // an imported / streamed track may not be in the catalogue — it still deserves a card
    if (!all.some((a) => a.key === here)) {
      all.unshift({
        key: here,
        title: (current.album || "").trim() || current.title,
        sub: current.artist,
        cover: current.cover,
        tracks: [current],
      });
    }
    return all;
  }, [catalog, current]);

  const here = current ? albumKey(current) : "";
  const hereIdx = Math.max(0, albums.findIndex((a) => a.key === here));

  // The fan re-centres on whatever is playing. The offset is remembered together with the
  // album it was browsed from, so a new track silently resets it — no effect, no cascade.
  const offset = fan.key === here ? fan.offset : 0;
  const centre = Math.min(albums.length - 1, Math.max(0, hereIdx + offset));

  if (!current || !albums.length || lyricsOpen) return null;

  const span = 3; // three cards on each side, like the reference fan
  const cards: { album: Album; d: number }[] = [];
  for (let d = -span; d <= span; d++) {
    const album = albums[centre + d];
    if (album) cards.push({ album, d });
  }

  return (
    <div className={`cf${lyricsOpen ? " is-lyrics" : ""}`} aria-label={`Альбомы ${current.artist}`}>
      {cards.map(({ album, d }) => {
        const abs = Math.abs(d);
        const active = d === 0;
        return (
          <button
            key={album.key}
            type="button"
            className={`cf-card${active ? " is-active" : ""}`}
            style={{
              transform: active && lyricsOpen
                ? // with the words on, the fan folds down to one card beside the lyrics
                  "translate(-50%, -50%) translateX(calc(var(--cf-w) * -0.13))"
                : `translate(-50%, -50%) translateX(calc(${d} * var(--cf-gap))) translateZ(${-abs * 92}px) rotateY(${d * -22}deg) scale(${1 - abs * 0.08})`,
              zIndex: 30 - abs,
              opacity: Math.max(0.3, 1 - abs * 0.13),
            }}
            onClick={() => {
              if (!active) play(album.tracks, 0);
            }}
            aria-label={active ? `${album.title} — играет` : `Играть ${album.title}`}
            tabIndex={active ? -1 : 0}
          >
            <Cover src={album.cover} seed={album.title} className="cf-art" rounded="rounded-[10px]" />
            <div className="cf-cap">
              <div className="cf-title">{album.title}</div>
              <div className="cf-sub">{album.sub}</div>
              {active && current && (
                <div className="cf-note">
                  {streamMode
                    ? streamKind === "sc"
                      ? "Видео недоступно — SoundCloud"
                      : "Видео недоступно — аудио"
                    : coverOnly
                      ? "Клипа нет — обложка"
                      : `♪ ${tempoFor(current)} BPM`}
                  {!streamMode && coverOnly ? ` · ♪ ${tempoFor(current)} BPM` : ""}
                </div>
              )}
            </div>
          </button>
        );
      })}

      {albums.length > 1 && (
        <div className="cf-dots">
          {albums.map((a, i) => (
            <button
              key={a.key}
              type="button"
              className={`cf-dot${i === centre ? " is-on" : ""}`}
              onClick={() => setFan({ key: here, offset: i - hereIdx })}
              aria-label={a.title}
            />
          ))}
        </div>
      )}
    </div>
  );
}
