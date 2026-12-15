"use client";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { Artist, Track } from "@/lib/types";
import { ArtistBubble, TrackCard } from "./cards";
import { HScroll, Presence } from "./ui";
import { CloseI, SearchI } from "./icons";

type Res = { tracks: Track[]; artists: Artist[]; web: Track[] };
const CHIPS = ["Yeat", "Juice WRLD", "Esdeekid", "Lucki", "Playboi Carti", "Kodak Black", "Скриптонит", "Travis Scott", "Егор Крид", "OBLADAET", "YASMI", "IVOXYGEN"];

export default function SearchPanel() {
  const open = useStore((s) => s.panel === "search");
  const play = useStore((s) => s.play);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Res | null>(null);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 200);
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRes(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const my = ++seq.current;
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
        const j = (await r.json()) as Res;
        if (my === seq.current) setRes(j);
      } catch {
        if (my === seq.current) setRes({ tracks: [], artists: [], web: [] });
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 320);
    return () => clearTimeout(id);
  }, [q]);

  const all = res ? [...res.tracks, ...res.web] : [];
  const empty = res && !all.length && !res.artists.length;

  return (
    <Presence open={open} className="panel-search fixed bottom-[104px] left-1/2 z-40 w-[min(880px,95vw)] -translate-x-1/2 sm:bottom-[112px]">
      <div className="glass-strong overflow-hidden rounded-[30px]">
        <div className="scroll-y max-h-[58vh] px-5 pb-2 pt-5">
          {!res && !loading && (
            <div>
              <div data-stagger className="mb-3 text-[15px] font-bold">Попробуйте найти</div>
              <div className="flex flex-wrap gap-2">
                {CHIPS.map((c) => (
                  <button key={c} data-stagger onClick={() => setQ(c)} className="hit rounded-full border border-white/15 bg-white/[0.07] px-4 py-2 text-[13px] font-medium">
                    {c}
                  </button>
                ))}
              </div>
              <p data-stagger className="mt-4 pb-2 text-[12px] text-white/45">Ищем по каталогу AURA и по всему интернету — трек откроется целиком вместе с клипом.</p>
            </div>
          )}

          {loading && !res && (
            <div className="flex gap-4 pb-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="w-[120px] shrink-0 animate-pulse">
                  <div className="aspect-square rounded-2xl bg-white/10" />
                  <div className="mt-2 h-3 w-20 rounded bg-white/10" />
                </div>
              ))}
            </div>
          )}

          {empty && <div className="py-8 text-center text-white/55">Ничего не нашлось по «{q}»</div>}

          {res && all.length > 0 && (
            <section className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
              <div data-stagger className="mb-3 text-[15px] font-bold">Лучшие результаты</div>
              <HScroll className="-mx-1 flex gap-4 px-1 pb-4">
                {all.map((t, i) => (
                  <TrackCard key={t.ytId} t={t} sub={`${t.source === "catalog" ? "Песня" : "Клип"} · ${t.artist}`} onPlay={() => play(all, i)} />
                ))}
              </HScroll>
            </section>
          )}

          {res && res.artists.length > 0 && (
            <section>
              <div data-stagger className="mb-3 text-[15px] font-bold">Исполнители</div>
              <HScroll className="-mx-1 flex gap-4 px-1 pb-4">
                {res.artists.map((a) => (
                  <ArtistBubble key={a.id} a={a} onOpen={() => useStore.getState().openHome({ kind: "artist", slug: a.slug })} />
                ))}
              </HScroll>
            </section>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-white/10 px-5 py-3.5">
          <SearchI size={18} className="shrink-0 text-white/60" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Исполнитель, трек, альбом… например: juice wrld toxic humans"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-white/35"
          />
          {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white" />}
          {q && (
            <button className="icon-btn !h-8 !w-8" onClick={() => setQ("")} aria-label="Очистить">
              <CloseI size={16} />
            </button>
          )}
        </div>
      </div>
    </Presence>
  );
}
