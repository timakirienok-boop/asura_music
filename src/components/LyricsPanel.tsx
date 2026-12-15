"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { activeLine, type LyricLine } from "@/lib/lyrics";
import { Presence } from "./ui";
import { CloseI, LyricsI } from "./icons";

type Data = { found: boolean; synced: boolean; instrumental?: boolean; lines: LyricLine[] };
type State = { ytId: string; data: Data };

const NONE: Data = { found: false, synced: false, lines: [] };
const memo = new Map<string, Data>();

/**
 * Subtitles: the words of the current track in a column on the right. The line that is being
 * sung is highlighted and the column scrolls with the music; tapping a line jumps to it.
 */
export default function LyricsPanel() {
  const open = useStore((s) => s.lyricsOpen);
  const current = useStore((s) => s.current);
  const time = useStore((s) => s.time);
  const setLyrics = useStore((s) => s.setLyrics);
  const [st, setSt] = useState<State | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  const track = useMemo(
    () => (current ? { ytId: current.ytId, artist: current.artist, title: current.title, duration: current.duration } : null),
    [current],
  );

  // load the words of the current track while the column is on
  useEffect(() => {
    if (!open || !track) return;
    const { ytId } = track;
    const ac = new AbortController();
    (async () => {
      await Promise.resolve(); // never set state synchronously inside the effect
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

  const data = st && track && st.ytId === track.ytId ? st.data : null;
  const loading = open && !!track && !data;
  const lines = useMemo(() => data?.lines ?? [], [data]);
  const idx = useMemo(() => activeLine(lines, time), [lines, time]);

  // keep the sung line in the middle of the column
  useEffect(() => {
    const box = scroll.current;
    const el = row.current;
    if (!box || !el || idx < 0) return;
    gsap.to(box, { scrollTop: el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2, duration: 0.7, ease: "power3.out", overwrite: true });
  }, [idx, open, lines]);

  const empty = (text: string) => <div className="py-6 text-center text-[13px] text-white/50">{text}</div>;

  return (
    <Presence open={open} origin="right" className="lyrics-panel pointer-events-none fixed right-5 top-1/2 z-10 w-[300px] -translate-y-[46%]">
        <div className="glass-strong pointer-events-auto flex max-h-[62vh] flex-col overflow-hidden rounded-[26px]">
          <div className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-3.5">
            <LyricsI size={16} className="text-[var(--accent)]" />
            <div className="text-[13px] font-semibold tracking-tight">Субтитры</div>
            {!!lines.length && <div className="ml-auto text-[10.5px] text-white/40">{data?.synced ? "синхронно" : "примерно"}</div>}
            <button className={`icon-btn !h-7 !w-7 ${lines.length ? "" : "ml-auto"}`} onClick={() => setLyrics(false)} aria-label="Закрыть субтитры">
              <CloseI size={14} />
            </button>
          </div>
          <div
            ref={scroll}
            className="lyrics-scroll scroll-y relative min-h-[120px] flex-1 px-4 pb-[34vh] pt-[16vh]"
            style={{ maskImage: "linear-gradient(to bottom,transparent,#000 16%,#000 78%,transparent)", WebkitMaskImage: "linear-gradient(to bottom,transparent,#000 16%,#000 78%,transparent)" }}
          >
            {!track
              ? empty("Включите трек — и здесь появятся слова")
              : loading
                ? empty("Ищу слова…")
                : !data?.found
                  ? empty("Слов для этого трека пока нет")
                  : data.instrumental
                    ? empty("Инструментал — слов нет")
                    : lines.map((l, i) => (
                        <button key={i} ref={i === idx ? row : undefined} onClick={() => useStore.getState().seek(l.t)} className={`lyric-line block w-full text-left ${i === idx ? "on" : i < idx ? "past" : ""}`}>
                          {l.text}
                        </button>
                      ))}
          </div>
        </div>
    </Presence>
  );
}
