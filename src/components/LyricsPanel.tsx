"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { activeLine, type LyricLine } from "@/lib/lyrics";
import { CloseI } from "./icons";

type Data = { found: boolean; synced: boolean; instrumental?: boolean; lines: LyricLine[] };
type State = { ytId: string; data: Data };

const NONE: Data = { found: false, synced: false, lines: [] };
const memo = new Map<string, Data>();

/** Centered, video-style subtitles with a bold italic caption treatment. */
export default function LyricsPanel() {
  const open = useStore((s) => s.lyricsOpen);
  const current = useStore((s) => s.current);
  const time = useStore((s) => s.time);
  const setLyrics = useStore((s) => s.setLyrics);
  const [st, setSt] = useState<State | null>(null);
  const track = useMemo(
    () => (current ? { ytId: current.ytId, artist: current.artist, title: current.title, duration: current.duration } : null),
    [current],
  );

  useEffect(() => {
    if (!open || !track) return;
    const { ytId } = track;
    const ac = new AbortController();
    (async () => {
      await Promise.resolve();
      const cached = memo.get(ytId);
      if (cached) return setSt({ ytId, data: cached });
      try {
        const qs = new URLSearchParams({ artist: track.artist, title: track.title, duration: String(track.duration || 0) });
        const r = await fetch(`/api/lyrics?${qs}`, { signal: ac.signal });
        const j = (r.ok ? await r.json() : null) as Data | null;
        const data = j && Array.isArray(j.lines) ? j : NONE;
        memo.set(ytId, data);
        if (!ac.signal.aborted) setSt({ ytId, data });
      } catch {
        if (!ac.signal.aborted) setSt({ ytId, data: NONE });
      }
    })();
    return () => ac.abort();
  }, [open, track]);

  if (!open) return null;
  const data = st && track && st.ytId === track.ytId ? st.data : null;
  const loading = !!track && !data;
  const lines = data?.lines ?? [];
  const idx = activeLine(lines, time);
  const currentIndex = idx >= 0 ? idx : 0;
  const currentLine = lines[currentIndex];
  const message = !track
    ? "Включите трек — и здесь появятся слова"
    : loading
      ? "Ищу слова…"
      : !data?.found
        ? "Слов для этого трека пока нет"
        : data.instrumental
          ? "Инструментал — слов нет"
          : "";

  return (
    <div className="lyrics-overlay" aria-live="polite">
      <button className="icon-btn lyrics-close" onClick={() => setLyrics(false)} aria-label="Закрыть субтитры">
        <CloseI size={16} />
      </button>
      <div className="lyrics-caption-wrap">
        <div className="lyrics-caption">
          {message || !currentLine ? (
            <div className="lyrics-empty">{message || "Слова скоро появятся"}</div>
          ) : (
            <div className="lyrics-lines">
              {currentIndex > 0 && <div className="lyric-line-prev" aria-hidden>{lines[currentIndex - 1].text}</div>}
              <button
                className="lyric-line-current"
                onClick={() => useStore.getState().seek(currentLine.t)}
                aria-label="Перейти к этой строке"
              >
                {currentLine.text}
              </button>
              {currentIndex + 1 < lines.length && <div className="lyric-line-next" aria-hidden>{lines[currentIndex + 1].text}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
