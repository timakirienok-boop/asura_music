"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useStore, type HomeView } from "@/lib/store";
import type { Track } from "@/lib/types";
import { ArtistBubble, TrackCard, TrackRow } from "./cards";
import { Cover, HScroll, Presence } from "./ui";
import { BackI, BrandIcon, HeartFillI, LinkI, PlayI, ShuffleI, SlidersI } from "./icons";
import WaveFeed from "./WaveFeed";

const TABS: { kind: HomeView["kind"]; label: string }[] = [
  { kind: "browse", label: "Главная" },
  { kind: "likes", label: "Любимое" },
  { kind: "playlists", label: "Плейлисты" },
  { kind: "wave", label: "Моя волна" },
];

function Rows({ list }: { list: Track[] }) {
  const play = useStore((s) => s.play);
  return (
    <div className="flex flex-col">
      {list.map((t, i) => (
        <TrackRow key={t.ytId + i} t={t} i={i} onPlay={() => play(list, i)} />
      ))}
    </div>
  );
}

export default function HomePanel() {
  const open = useStore((s) => s.panel === "home");
  const view = useStore((s) => s.homeView);
  const artists = useStore((s) => s.artists);
  const catalog = useStore((s) => s.catalog);
  const user = useStore((s) => s.user);
  const playlists = useStore((s) => s.playlists);
  const likedTracks = useStore((s) => s.likedTracks);
  const play = useStore((s) => s.play);
  const body = useRef<HTMLDivElement>(null);
  const [plTracks, setPlTracks] = useState<{ id: number; name: string; tracks: Track[] } | null>(null);

  const key = view.kind + ("slug" in view ? view.slug : "") + ("id" in view ? view.id : "");

  useEffect(() => {
    if (open && (view.kind === "likes" || view.kind === "wave")) useStore.getState().refreshLikes();
  }, [open, view.kind]);

  useEffect(() => {
    if (view.kind !== "playlist") return;
    setPlTracks(null);
    fetch(`/api/playlists/${view.id}`)
      .then((r) => r.json())
      .then((j) => j.tracks && setPlTracks({ id: view.id, name: j.playlist.name, tracks: j.tracks }))
      .catch(() => {});
  }, [view]);

  // animate content swap between views
  useEffect(() => {
    if (!body.current) return;
    gsap.fromTo(body.current.querySelectorAll("[data-stagger]"), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, stagger: { each: 0.03, amount: 0.45 }, ease: "power3.out" });
  }, [key, plTracks?.id, likedTracks.length]);

  const genreRows = useMemo(() => {
    const g = new Map<string, Track[]>();
    const genreOf = new Map(artists.map((a) => [a.name, a.genre]));
    for (const t of catalog) {
      const k = genreOf.get(t.artist) || "Разное";
      (g.get(k) ?? g.set(k, []).get(k)!).push(t);
    }
    return [...g.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  }, [artists, catalog]);

  const hot = useMemo(() => {
    const out: Track[] = [];
    const by = new Map<string, Track[]>();
    catalog.forEach((t) => (by.get(t.artist) ?? by.set(t.artist, []).get(t.artist)!).push(t));
    for (let r = 0; r < 2; r++) by.forEach((l) => l[r] && out.push(l[r]));
    return out.slice(0, 30);
  }, [catalog]);

  const setView = (v: HomeView) => useStore.setState({ homeView: v });
  const artist = view.kind === "artist" ? artists.find((a) => a.slug === view.slug) : null;
  const artistTracks = artist ? catalog.filter((t) => t.artist === artist.name) : [];

  const needLogin = (
    <div className="grid place-items-center gap-3 py-10 text-center">
      <p className="text-white/60">Войдите, чтобы сохранять любимые треки и переносить плейлисты.</p>
      <button className="btn-accent" onClick={() => useStore.setState({ authOpen: true })}>
        Войти или создать аккаунт
      </button>
    </div>
  );

  return (
    <Presence open={open} className="panel-home fixed bottom-[104px] left-1/2 z-40 w-[min(900px,95vw)] -translate-x-1/2 sm:bottom-[112px]">
      <div className="glass-strong overflow-hidden rounded-[30px]">
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-4 pt-3 scrollbar-none">
          {view.kind === "artist" || view.kind === "playlist" ? (
            <button className="icon-btn mb-2" onClick={() => setView({ kind: view.kind === "playlist" ? "playlists" : "browse" })} aria-label="Назад">
              <BackI size={20} />
            </button>
          ) : null}
          {TABS.map((t) => {
            const active = view.kind === t.kind || (t.kind === "browse" && view.kind === "artist") || (t.kind === "playlists" && view.kind === "playlist");
            return (
              <button key={t.kind} onClick={() => setView({ kind: t.kind } as HomeView)} className={`relative shrink-0 px-4 pb-3 pt-1.5 text-[14px] font-semibold transition-colors ${active ? "text-white" : "text-white/50 hover:text-white/80"}`}>
                {t.label}
                {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full" style={{ background: "var(--accent)", boxShadow: "0 0 14px var(--accent)" }} />}
              </button>
            );
          })}
          <div className="ml-auto mb-2 flex shrink-0 items-center gap-1">
            <span className="hide-sm text-[11px] text-white/40">{catalog.length} треков · {artists.length} исполнителей</span>
            <button className="icon-btn !h-8 !w-8" aria-label="Эквалайзер" title="Конфигуратор эквалайзера" onClick={() => useStore.setState({ panel: "equalizer", sourceMenu: false, profileOpen: false })}>
              <SlidersI size={17} />
            </button>
          </div>
        </div>

        <div ref={body} className="scroll-y max-h-[58vh] px-5 py-4">
          {view.kind === "browse" && (
            <>
              <div data-stagger className="mb-3 text-[15px] font-bold">Исполнители</div>
              <HScroll className="-mx-1 flex gap-3 px-1 pb-4">
                {artists.map((a) => (
                  <ArtistBubble key={a.id} a={a} onOpen={() => setView({ kind: "artist", slug: a.slug })} />
                ))}
              </HScroll>
              <div data-stagger className="mb-3 text-[15px] font-bold">Сейчас слушают</div>
              <HScroll className="-mx-1 flex gap-4 px-1 pb-4">
                {hot.map((t, i) => (
                  <TrackCard key={t.ytId} t={t} onPlay={() => play(hot, i)} />
                ))}
              </HScroll>
              {genreRows.map(([g, list]) => (
                <div key={g}>
                  <div data-stagger className="mb-3 text-[15px] font-bold">{g}</div>
                  <HScroll className="-mx-1 flex gap-4 px-1 pb-4">
                    {list.slice(0, 18).map((t, i) => (
                      <TrackCard key={t.ytId} t={t} onPlay={() => play(list, i)} />
                    ))}
                  </HScroll>
                </div>
              ))}
            </>
          )}

          {view.kind === "artist" && artist && (
            <>
              <div data-stagger className="mb-4 flex items-center gap-5">
                <div className="h-[96px] w-[96px] shrink-0 overflow-hidden rounded-full ring-2 ring-[var(--accent)]" style={{ boxShadow: "0 0 40px var(--accent-glow)" }}>
                  <Cover src={artist.image} seed={artist.name} className="h-full w-full" rounded="rounded-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[34px] font-semibold leading-none">{artist.name}</div>
                  <div className="mt-1.5 text-[13px] text-white/60">{artist.genre} · {artistTracks.length} треков</div>
                </div>
                <button className="btn-accent flex items-center gap-2" onClick={() => artistTracks.length && play(artistTracks, 0)}>
                  <PlayI size={16} /> Слушать
                </button>
                <button className="icon-btn hide-sm border border-white/15" aria-label="Перемешать" onClick={() => artistTracks.length && play([...artistTracks].sort(() => Math.random() - 0.5), 0)}>
                  <ShuffleI size={18} />
                </button>
              </div>
              <Rows list={artistTracks} />
            </>
          )}

          {view.kind === "likes" &&
            (!user ? needLogin : likedTracks.length ? (
              <>
                <div data-stagger className="mb-3 flex items-center gap-2 text-[15px] font-bold"><HeartFillI size={16} className="text-[var(--accent)]" /> Любимые треки</div>
                <Rows list={likedTracks} />
              </>
            ) : (
              <div className="py-10 text-center text-white/55">Пока пусто — нажмите ♥ у трека, который понравился.</div>
            ))}

          {view.kind === "playlists" &&
            (!user ? (
              needLogin
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <button data-stagger onClick={() => useStore.setState({ panel: "import", importPlatform: "auto" })} className="hit grid aspect-square place-items-center rounded-2xl border border-dashed border-white/25 p-3 text-center">
                  <div>
                    <LinkI size={28} className="mx-auto mb-2 text-[var(--accent)]" />
                    <div className="text-[13px] font-semibold">Перенести плейлист</div>
                    <div className="text-[11px] text-white/50">Spotify · SoundCloud · …</div>
                  </div>
                </button>
                {playlists.map((p) => (
                  <button key={p.id} data-stagger onClick={() => setView({ kind: "playlist", id: p.id })} className="group text-left">
                    <div className="relative overflow-hidden rounded-2xl ring-1 ring-white/15 transition-transform group-hover:scale-[1.03]">
                      <Cover src={p.cover} seed={p.name} className="aspect-square w-full" rounded="rounded-2xl" />
                      <div className="absolute left-2 top-2"><BrandIcon id={p.platform} size={24} /></div>
                    </div>
                    <div className="mt-2 truncate text-[13px] font-semibold">{p.name}</div>
                    <div className="text-[11px] text-white/55">{p.count} треков</div>
                  </button>
                ))}
              </div>
            ))}

          {view.kind === "wave" && <WaveFeed />}

          {view.kind === "playlist" &&
            (plTracks ? (
              <>
                <div data-stagger className="mb-3 flex items-center justify-between">
                  <div className="font-display text-[26px] font-semibold">{plTracks.name}</div>
                  <button className="btn-accent flex items-center gap-2" onClick={() => plTracks.tracks.length && play(plTracks.tracks, 0)}>
                    <PlayI size={16} /> Слушать
                  </button>
                </div>
                <Rows list={plTracks.tracks} />
              </>
            ) : (
              <div className="py-10 text-center text-white/50">Загружаю…</div>
            ))}
        </div>
      </div>
    </Presence>
  );
}
