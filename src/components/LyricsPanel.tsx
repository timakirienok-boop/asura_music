"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { activeLine, type LyricLine } from "@/lib/lyrics";
import { CloseI } from "./icons";

type Data = { found: boolean; synced: boolean; instrumental?: boolean; lines: LyricLine[] };
type State = { ytId: string; data: Data };

const NONE: Data = { found: false, synced: false, lines: [] };
const memo = new Map<string, Data>();

/** One line of karaoke: the word being sung right now is the only yellow one. */
function Line({ text, onWord }: { text: string; onWord: number }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((word, i) => (
        <span key={`${word}-${i}`} className={`k-word${i === onWord ? " is-on" : ""}`}>
          {word}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

function RisingLine({ text, cls, onWord }: { text: string; cls: string; onWord?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !cls.includes("is-now")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(
      el,
      { y: 26, opacity: 0, filter: "blur(6px)" },
      { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.6, ease: "expo.out", clearProps: "filter" },
    );
    return () => {
      tween.kill();
    };
  }, [text, cls]);
  return (
    <div ref={ref} className={`k-line ${cls}`}>
      {onWord == null ? text : <Line text={text} onWord={onWord} />}
    </div>
  );
}

/** Synced lyrics, right on time: heavy serif lines that rise one by one, word in yellow. */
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
  const message = !track
    ? "Включите трек — и здесь появятся слова"
    : loading
      ? "Ищу слова…"
      : !data?.found
        ? "Слов для этого трека пока нет"
        : data.instrumental
          ? "Инструментал — слов нет"
          : "";

  const now = lines[idx >= 0 ? idx : -1];
  const nextLine = lines[idx + 1];
  const prevLine = idx > 0 ? lines[idx - 1] : undefined;
  // word-level timing: the words of a line are spread evenly until the next line starts
  const span = now ? Math.max(0.6, (nextLine?.t ?? now.t + 4) - now.t) : 1;
  const wordsNow = now ? now.text.split(/\s+/).filter(Boolean).length : 0;
  const onWord = now ? Math.min(wordsNow - 1, Math.floor(((time - now.t) / span) * wordsNow)) : -1;

  return (
    <div className="karaoke" aria-live="polite">
      <button className="icon-btn lyrics-close" onClick={() => setLyrics(false)} aria-label="Закрыть текст">
        <CloseI size={16} />
      </button>

      {message || !now ? (
        <div className="k-empty">{message || "Слова скоро появятся"}</div>
      ) : (
        <>
          {prevLine && <RisingLine text={prevLine.text} cls="is-prev" />}
          <RisingLine key={`${now.t}-${now.text}`} text={now.text} cls="is-now" onWord={onWord} />
          {nextLine && <RisingLine key={`${nextLine.t}-${nextLine.text}`} text={nextLine.text} cls="is-next" />}
        </>
      )}
    </div>
  );
}
