"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { activeLine, type LyricLine } from "@/lib/lyrics";
import { CloseI } from "./icons";

type Data = { found: boolean; synced: boolean; instrumental?: boolean; lines: LyricLine[] };
type State = { ytId: string; data: Data };

const NONE: Data = { found: false, synced: false, lines: [] };
const memo = new Map<string, Data>();

/** Keep captions compact and stack short phrases like the reference, without changing seek times. */
function captionGroups(text: string): string[][] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words.length ? [words] : [];
  if (words.length <= 3) return words.map((word) => [word]);

  const lineCount = Math.min(3, Math.max(2, Math.ceil(words.length / 3)));
  const base = Math.floor(words.length / lineCount);
  const extra = words.length % lineCount;
  let cursor = 0;
  return Array.from({ length: lineCount }, (_, row) => {
    const count = base + (row < extra ? 1 : 0);
    const group = words.slice(cursor, cursor + count);
    cursor += count;
    return group;
  });
}

function CaptionLine({ text, onSeek }: { text: string; onSeek: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const groups = captionGroups(text);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const words = el.querySelectorAll<HTMLElement>("[data-caption-word]");
    if (!words.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(
      words,
      { opacity: 0, y: 14, rotate: 1.5 },
      {
        opacity: 1,
        y: 0,
        rotate: 0,
        duration: 0.42,
        stagger: 0.035,
        ease: "power3.out",
        clearProps: "transform,opacity",
      },
    );
    return () => {
      tween.kill();
      gsap.set(words, { clearProps: "all" });
    };
  }, [text]);

  return (
    <button
      ref={ref}
      type="button"
      className="lyric-line-current"
      onClick={onSeek}
      aria-label="Перейти к этой строке"
    >
      {groups.map((group, rowIndex) => (
        <Fragment key={rowIndex}>
          <span className="caption-row">
            {group.map((word, wordIndex) => (
              <Fragment key={`${rowIndex}-${wordIndex}`}>
                <span data-caption-word className="caption-word">{word}</span>
                {wordIndex < group.length - 1 ? " " : null}
              </Fragment>
            ))}
          </span>
          {rowIndex < groups.length - 1 ? " " : null}
        </Fragment>
      ))}
    </button>
  );
}

/** Stacked, condensed video-style captions with a soft word-by-word entrance. */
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
  const currentLine = lines[idx >= 0 ? idx : 0];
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
              <CaptionLine
                key={`${currentLine.t}-${currentLine.text}`}
                text={currentLine.text}
                onSeek={() => useStore.getState().seek(currentLine.t)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
