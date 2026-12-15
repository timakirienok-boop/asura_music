"use client";
import { useStore } from "@/lib/store";
import { fmtTime, type Artist, type Track } from "@/lib/types";
import { Cover, Equalizer } from "./ui";
import { HeartFillI, HeartI, PlayI } from "./icons";

export function TrackCard({ t, onPlay, sub }: { t: Track; onPlay: () => void; sub?: string }) {
  const active = useStore((s) => s.current?.ytId === t.ytId);
  const playing = useStore((s) => s.playing);
  return (
    <button data-stagger onClick={onPlay} className="group w-[116px] shrink-0 text-left sm:w-[126px]">
      <div className="relative overflow-hidden rounded-2xl ring-1 ring-white/15 transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-[1.03]" style={active ? { boxShadow: "0 0 0 2px var(--accent), 0 14px 30px -10px var(--accent-glow)" } : undefined}>
        <Cover src={t.cover} seed={t.title} className="aspect-square w-full" rounded="rounded-2xl" />
        <div className={`absolute inset-0 grid place-items-center bg-black/35 transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
          {active ? (
            <Equalizer active={playing} h={20} />
          ) : (
            <span className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-black">
              <PlayI size={18} />
            </span>
          )}
        </div>
      </div>
      <div className="mt-2 truncate text-[12.5px] font-semibold leading-tight">{t.title}</div>
      <div className="truncate text-[11px] text-white/60">{sub ?? t.artist}</div>
    </button>
  );
}

export function ArtistBubble({ a, onOpen }: { a: Artist; onOpen: () => void }) {
  return (
    <button data-stagger onClick={onOpen} className="group w-[84px] shrink-0 text-center sm:w-[92px]">
      <div className="mx-auto h-[72px] w-[72px] overflow-hidden rounded-full ring-1 ring-white/20 transition-all duration-300 group-hover:scale-110 group-hover:ring-2 group-hover:ring-[var(--accent)] sm:h-[80px] sm:w-[80px]">
        <Cover src={a.image} seed={a.name} className="h-full w-full" rounded="rounded-full" />
      </div>
      <div className="mt-2 truncate text-[12px] font-semibold">{a.name}</div>
    </button>
  );
}

export function TrackRow({ t, i, onPlay }: { t: Track; i: number; onPlay: () => void }) {
  const active = useStore((s) => s.current?.ytId === t.ytId);
  const playing = useStore((s) => s.playing);
  const liked = useStore((s) => !!s.liked[t.ytId]);
  const toggleLike = useStore((s) => s.toggleLike);
  return (
    <div data-stagger onClick={onPlay} className={`hit group flex items-center gap-3 rounded-2xl px-2.5 py-2 ${active ? "bg-white/12" : ""}`}>
      <div className="w-5 text-center text-[12px] text-white/50">{active ? <Equalizer active={playing} h={12} /> : i + 1}</div>
      <Cover src={t.cover} seed={t.title} className="h-10 w-10 shrink-0" rounded="rounded-lg" />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-[13.5px] font-semibold leading-tight ${active ? "text-[var(--accent)]" : ""}`}>{t.title}</div>
        <div className="truncate text-[11.5px] text-white/60">{t.artist}</div>
      </div>
      <div className="hide-sm w-40 truncate text-[12px] text-white/45">{t.album}</div>
      <button
        aria-label="Нравится"
        className={`icon-btn !h-8 !w-8 ${liked ? "on" : "opacity-0 group-hover:opacity-100"}`}
        onClick={(e) => {
          e.stopPropagation();
          toggleLike(t);
        }}
      >
        {liked ? <HeartFillI size={17} /> : <HeartI size={17} />}
      </button>
      <div className="w-10 text-right text-[12px] tabular-nums text-white/50">{fmtTime(t.duration)}</div>
    </div>
  );
}
