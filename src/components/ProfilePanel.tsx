"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { fmtTime, type Playlist, type Track } from "@/lib/types";
import { Cover, Equalizer, Presence } from "./ui";
import { BackI, BrandIcon, CloseI, EditI, HeartFillI, HeartI, LinkI, LogoutI, PlayI, PlusI, SearchI, ShuffleI, TrashI } from "./icons";

type Tab = "playlists" | "added" | "liked";
type Me = { id: number; email: string; name: string; createdAt: string | null };
type Profile = { user: Me; playlists: Playlist[]; liked: Track[]; added: Track[] };
type Detail = { id: number; name: string; cover: string; platform: string; tracks: Track[] };

const H = { "Content-Type": "application/json" };
const TABS: { id: Tab; label: string }[] = [
  { id: "playlists", label: "Плейлисты" },
  { id: "added", label: "Добавленные" },
  { id: "liked", label: "Любимые" },
];

/** 1 трек · 2 трека · 5 треков */
function tracks(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  const word = m10 === 1 && m100 !== 11 ? "трек" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "трека" : "треков";
  return `${n} ${word}`;
}

function Row({
  t,
  i,
  list,
  onAdd,
  onRemove,
  onLiked,
}: {
  t: Track;
  i: number;
  list: Track[];
  onAdd?: (t: Track) => void;
  onRemove?: (t: Track) => void;
  onLiked?: () => void;
}) {
  const current = useStore((s) => s.current?.ytId === t.ytId);
  const playing = useStore((s) => s.playing);
  const liked = useStore((s) => !!s.liked[t.ytId]);
  const play = useStore((s) => s.play);
  const toggleLike = useStore((s) => s.toggleLike);
  return (
    <div data-stagger onClick={() => play(list, i)} className={`hit group flex items-center gap-3 rounded-2xl px-2.5 py-2 ${current ? "bg-white/12" : ""}`}>
      <div className="w-5 text-center text-[12px] text-white/50">{current ? <Equalizer active={playing} h={12} /> : i + 1}</div>
      <Cover src={t.cover} seed={t.title} className="h-10 w-10 shrink-0" rounded="rounded-lg" />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-[13.5px] font-semibold leading-tight ${current ? "text-[var(--accent)]" : ""}`}>{t.title}</div>
        <div className="truncate text-[11.5px] text-white/60">{t.artist}</div>
      </div>
      <div className="hide-sm w-36 truncate text-[12px] text-white/45">{t.album}</div>
      <button
        aria-label="Нравится"
        className={`icon-btn !h-8 !w-8 ${liked ? "on" : "opacity-70 group-hover:opacity-100"}`}
        onClick={(e) => {
          e.stopPropagation();
          toggleLike(t).then(() => onLiked?.());
        }}
      >
        {liked ? <HeartFillI size={17} /> : <HeartI size={17} />}
      </button>
      {onAdd && (
        <button
          aria-label="Добавить в плейлист"
          className="icon-btn !h-8 !w-8 opacity-70 group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            onAdd(t);
          }}
        >
          <PlusI size={17} />
        </button>
      )}
      {onRemove && (
        <button
          aria-label="Убрать из плейлиста"
          className="icon-btn !h-8 !w-8 opacity-70 hover:text-red-300 group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(t);
          }}
        >
          <CloseI size={15} />
        </button>
      )}
      <div className="hide-xs w-10 text-right text-[12px] tabular-nums text-white/50">{fmtTime(t.duration)}</div>
    </div>
  );
}

function Rows({ list, onAdd, onRemove, onLiked }: { list: Track[]; onAdd?: (t: Track) => void; onRemove?: (t: Track) => void; onLiked?: () => void }) {
  return (
    <div className="flex flex-col">
      {list.map((t, i) => (
        <Row key={t.ytId + i} t={t} i={i} list={list} onAdd={onAdd} onRemove={onRemove} onLiked={onLiked} />
      ))}
    </div>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.06] px-3 py-1.5 text-[12px] text-white/60">
      <b className="font-display text-[15px] font-semibold text-white">{n}</b> {label}
    </div>
  );
}

export default function ProfilePanel() {
  const open = useStore((s) => s.profileOpen);
  const user = useStore((s) => s.user);
  const play = useStore((s) => s.play);
  const bgNote = useStore((s) => s.bgNote);

  const [data, setData] = useState<Profile | null>(null);
  const [err, setErr] = useState("");
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<Tab>("playlists");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [editName, setEditName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [renameId, setRenameId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [addFor, setAddFor] = useState<Track | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Track[] | null>(null);
  const [searching, setSearching] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);

  const toast = (m: string) => useStore.getState().showToast(m);
  const refresh = () => setReload((n) => n + 1);
  const loading = !data && !err;

  // profile data (re)loads whenever the cabinet opens or something changed
  useEffect(() => {
    if (!open || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/profile");
        const j = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (!r.ok) throw new Error(j.error || "Не удалось загрузить профиль");
        setData(j);
        setErr("");
        useStore.setState({ playlists: j.playlists }); // keeps the home panel's list in sync
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Ошибка");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, user, reload]);

  // leaving the cabinet resets its sub-views
  useEffect(() => {
    if (!open) return;
    return () => {
      setAddFor(null);
      setDetail(null);
      setConfirmId(null);
      setEditName(false);
      setCreating(false);
      setRenameId(null);
      setQuery("");
      setResults(null);
      setSearching(false);
    };
  }, [open]);

  useEffect(() => {
    if (!body.current) return;
    gsap.fromTo(body.current.querySelectorAll("[data-stagger]"), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, stagger: { each: 0.025, amount: 0.35 }, ease: "power3.out" });
  }, [tab, detail?.id, detail?.tracks.length, results, data?.liked.length, data?.added.length, data?.playlists.length]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    useStore.setState({ user: null, liked: {}, playlists: [], likedTracks: [], profileOpen: false });
    setData(null);
    toast("Вы вышли из аккаунта");
  };

  const saveName = async () => {
    const name = nameDraft.trim();
    if (name.length < 2) return toast("Имя — от 2 до 40 символов");
    const r = await fetch("/api/profile", { method: "PATCH", headers: H, body: JSON.stringify({ name }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || "Не удалось сохранить имя");
    useStore.setState((s) => ({ user: s.user ? { ...s.user, name: j.user.name } : s.user }));
    setEditName(false);
    refresh();
    toast("Имя изменено");
  };

  const loadDetail = async (id: number) => {
    try {
      const r = await fetch(`/api/playlists/${id}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Не удалось открыть плейлист");
      setDetail({ id, name: j.playlist.name, cover: j.playlist.cover, platform: j.playlist.platform, tracks: j.tracks });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setDetailLoading(false);
    }
  };
  const openDetail = (id: number) => {
    setDetail(null);
    setDetailLoading(true);
    loadDetail(id);
  };

  const createPlaylist = async (raw: string): Promise<Playlist | null> => {
    const name = raw.trim();
    if (!name) return null;
    const r = await fetch("/api/playlists", { method: "POST", headers: H, body: JSON.stringify({ name }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      toast(j.error || "Не удалось создать плейлист");
      return null;
    }
    const pl = j.playlist as Playlist;
    setData((d) => (d ? { ...d, playlists: [pl, ...d.playlists.filter((p) => p.id !== pl.id)] } : d));
    toast(`Плейлист «${pl.name}» создан`);
    return pl;
  };

  const submitCreate = async () => {
    const pl = await createPlaylist(newName);
    if (pl) {
      setNewName("");
      setCreating(false);
      refresh();
    }
  };

  const removePlaylist = async (id: number) => {
    const r = await fetch(`/api/playlists/${id}`, { method: "DELETE" });
    if (!r.ok) return toast("Не удалось удалить плейлист");
    setConfirmId(null);
    setData((d) => (d ? { ...d, playlists: d.playlists.filter((p) => p.id !== id) } : d));
    refresh();
    toast("Плейлист удалён");
  };

  const renamePlaylist = async (id: number) => {
    const name = renameDraft.trim();
    if (!name) return;
    const r = await fetch(`/api/playlists/${id}`, { method: "PATCH", headers: H, body: JSON.stringify({ name }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || "Не удалось переименовать");
    setRenameId(null);
    setDetail((d) => (d && d.id === id ? { ...d, name: j.playlist.name } : d));
    setData((d) => (d ? { ...d, playlists: d.playlists.map((p) => (p.id === id ? { ...p, name: j.playlist.name } : p)) } : d));
    toast("Название изменено");
  };

  const addTo = async (playlistId: number, t: Track, name?: string) => {
    const r = await fetch(`/api/playlists/${playlistId}`, { method: "POST", headers: H, body: JSON.stringify({ track: t }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || "Не удалось добавить трек");
    const pl = name ?? data?.playlists.find((p) => p.id === playlistId)?.name ?? "плейлист";
    toast(j.already ? `Трек уже есть в «${pl}»` : `Добавлено в «${pl}»`);
    setAddFor(null);
    if (typeof j.count === "number") setData((d) => (d ? { ...d, playlists: d.playlists.map((p) => (p.id === playlistId ? { ...p, count: j.count } : p)) } : d));
    refresh();
    if (detail?.id === playlistId) loadDetail(playlistId);
  };

  const createAndAdd = async () => {
    if (!addFor || !newName.trim()) return;
    const pl = await createPlaylist(newName);
    setNewName("");
    if (pl) await addTo(pl.id, addFor, pl.name);
  };

  const removeFromPlaylist = async (playlistId: number, t: Track) => {
    if (!t.id) return;
    const r = await fetch(`/api/playlists/${playlistId}?trackId=${t.id}`, { method: "DELETE" });
    if (!r.ok) return toast("Не удалось убрать трек");
    setDetail((d) => (d && d.id === playlistId ? { ...d, tracks: d.tracks.filter((x) => x.id !== t.id) } : d));
    refresh();
    toast("Трек убран из плейлиста");
  };

  const onQuery = (v: string) => {
    setQuery(v);
    clearTimeout(timer.current);
    const term = v.trim();
    if (term.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const my = ++seq.current;
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
        const j = (await r.json()) as { tracks?: Track[]; web?: Track[] };
        if (my === seq.current) setResults([...(j.tracks ?? []), ...(j.web ?? [])]);
      } catch {
        if (my === seq.current) setResults([]);
      } finally {
        if (my === seq.current) setSearching(false);
      }
    }, 350);
  };

  if (!user) return null;
  const since = data?.user.createdAt ? new Date(data.user.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }) : "";
  const sinceShort = data?.user.createdAt ? new Date(data.user.createdAt).toLocaleDateString("ru-RU") : "";
  const count = (id: Tab) => (!data ? "" : id === "playlists" ? ` ${data.playlists.length}` : id === "added" ? ` ${data.added.length}` : ` ${data.liked.length}`);

  return (
    <>
      <Presence open={open} className="panel-profile fixed bottom-[104px] left-1/2 z-40 w-[min(900px,95vw)] -translate-x-1/2 sm:bottom-[112px]">
        <div className="glass-strong overflow-hidden rounded-[30px]">
          {/* ---------- account ---------- */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-white/10 px-5 pb-3.5 pt-4">
            <div
              className="grid h-14 w-14 shrink-0 place-items-center rounded-full font-display text-[24px] font-semibold sm:h-16 sm:w-16 sm:text-[26px]"
              style={{ background: "linear-gradient(135deg,hsl(var(--h) 95% 60%),hsl(calc(var(--h) + 50) 90% 50%))", boxShadow: "0 0 36px var(--accent-glow)" }}
            >
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              {editName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveName();
                  }}
                  className="flex items-center gap-2"
                >
                  <input className="ph-input max-w-[240px] !py-2" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={40} autoFocus />
                  <button className="btn-accent !px-3.5 !py-2">Сохранить</button>
                  <button type="button" className="icon-btn !h-8 !w-8" onClick={() => setEditName(false)} aria-label="Отмена">
                    <CloseI size={16} />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <div className="font-display truncate text-[22px] font-semibold leading-none sm:text-[30px]">{user.name}</div>
                  <button
                    className="icon-btn !h-8 !w-8"
                    aria-label="Изменить имя"
                    onClick={() => {
                      setNameDraft(user.name);
                      setEditName(true);
                    }}
                  >
                    <EditI size={15} />
                  </button>
                </div>
              )}
              <div className="mt-1.5 truncate text-[12.5px] text-white/55">
                {user.email}
                {since && <span className="hide-sm"> · в AURA с {since}</span>}
                {sinceShort && <span className="show-xs"> · с {sinceShort}</span>}
              </div>
            </div>
            <button aria-label="Выйти" className="hit flex items-center gap-2 rounded-full border border-white/15 p-2 text-[12.5px] font-semibold text-white/80 sm:order-2 sm:px-3.5 sm:py-2" onClick={logout}>
              <LogoutI size={15} /> <span className="hide-sm">Выйти</span>
            </button>
            {data && (
              <div className="flex w-full flex-wrap gap-2 sm:order-1 sm:ml-auto sm:w-auto">
                <Stat n={data.playlists.length} label="плейлистов" />
                <Stat n={data.liked.length} label="лайков" />
                <Stat n={data.added.length} label="добавлено" />
              </div>
            )}
          </div>

          {bgNote && (
            <div className="border-b border-white/10 px-5 py-2 text-[11.5px] text-white/55">
              <span className="font-semibold text-white/75">Фоновый режим:</span> {bgNote}
            </div>
          )}

          {/* ---------- tabs ---------- */}
          <div className="profile-tabs flex items-center gap-1 px-4 pt-2">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setTab(t.id);
                    setDetail(null);
                  }}
                  className={`relative whitespace-nowrap px-4 pb-3 pt-1.5 text-[14px] font-semibold transition-colors ${active ? "text-white" : "text-white/50 hover:text-white/80"}`}
                >
                  {t.label}
                  <span className="text-[11px] font-normal text-white/45">{count(t.id)}</span>
                  {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full" style={{ background: "var(--accent)", boxShadow: "0 0 14px var(--accent)" }} />}
                </button>
              );
            })}
          </div>

          {/* ---------- content ---------- */}
          <div ref={body} className="scroll-y max-h-[52vh] px-5 py-4">
            {loading ? (
              <div className="py-10 text-center text-white/50">Загружаю профиль…</div>
            ) : err ? (
              <div className="grid place-items-center gap-3 py-10 text-center">
                <div className="text-red-200">{err}</div>
                <button className="btn-accent" onClick={refresh}>
                  Повторить
                </button>
              </div>
            ) : (
              <>
                {tab === "playlists" &&
                  (detail || detailLoading ? (
                    detail ? (
                      <>
                        <div data-stagger className="mb-3 flex flex-wrap items-center gap-3">
                          <button className="icon-btn" onClick={() => setDetail(null)} aria-label="Назад">
                            <BackI size={20} />
                          </button>
                          <Cover src={detail.cover} seed={detail.name} className="h-12 w-12 shrink-0" rounded="rounded-xl" />
                          <div className="min-w-0 flex-1">
                            {renameId === detail.id ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  renamePlaylist(detail.id);
                                }}
                                className="flex items-center gap-2"
                              >
                                <input className="ph-input max-w-[220px] !py-1.5" value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)} maxLength={80} autoFocus />
                                <button className="btn-accent !px-3 !py-2">Сохранить</button>
                                <button type="button" className="icon-btn !h-8 !w-8" onClick={() => setRenameId(null)} aria-label="Отмена">
                                  <CloseI size={16} />
                                </button>
                              </form>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <div className="font-display truncate text-[22px] font-semibold leading-tight">{detail.name}</div>
                                <button
                                  className="icon-btn !h-7 !w-7"
                                  aria-label="Переименовать"
                                  onClick={() => {
                                    setRenameDraft(detail.name);
                                    setRenameId(detail.id);
                                  }}
                                >
                                  <EditI size={14} />
                                </button>
                              </div>
                            )}
                            <div className="text-[11.5px] text-white/55">{tracks(detail.tracks.length)}</div>
                          </div>
                          <button className="btn-accent flex items-center gap-2" onClick={() => detail.tracks.length && play(detail.tracks, 0)}>
                            <PlayI size={16} /> Слушать
                          </button>
                          <button className="icon-btn border border-white/15" aria-label="Перемешать" onClick={() => detail.tracks.length && play([...detail.tracks].sort(() => Math.random() - 0.5), 0)}>
                            <ShuffleI size={18} />
                          </button>
                        </div>
                        {detail.tracks.length ? (
                          <Rows list={detail.tracks} onRemove={(t) => removeFromPlaylist(detail.id, t)} onLiked={refresh} />
                        ) : (
                          <div className="py-8 text-center text-white/55">Плейлист пуст — нажмите «＋» у любого трека, чтобы добавить его сюда.</div>
                        )}
                      </>
                    ) : (
                      <div className="py-10 text-center text-white/50">Загружаю…</div>
                    )
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      {creating ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            submitCreate();
                          }}
                          className="flex flex-col justify-center gap-2 rounded-2xl border border-dashed border-white/25 p-3"
                        >
                          <input className="ph-input !px-3 !py-2" placeholder="Название…" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} autoFocus />
                          <div className="flex gap-2">
                            <button className="btn-accent flex-1 !px-2 !py-2 text-[12.5px]">Создать</button>
                            <button type="button" className="hit rounded-[14px] px-3 py-2 text-[12.5px] text-white/60" onClick={() => setCreating(false)}>
                              Отмена
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button data-stagger onClick={() => setCreating(true)} className="hit grid aspect-square place-items-center rounded-2xl border border-dashed border-white/25 p-3 text-center">
                          <div>
                            <PlusI size={28} className="mx-auto mb-2 text-[var(--accent)]" />
                            <div className="text-[13px] font-semibold">Новый плейлист</div>
                            <div className="text-[11px] text-white/50">свой, вручную</div>
                          </div>
                        </button>
                      )}
                      {data!.playlists.map((p) => (
                        <div key={p.id} data-stagger className="group relative" onMouseLeave={() => setConfirmId((c) => (c === p.id ? null : c))}>
                          <button onClick={() => openDetail(p.id)} className="block w-full text-left">
                            <div className="relative overflow-hidden rounded-2xl ring-1 ring-white/15 transition-transform group-hover:scale-[1.03]">
                              <Cover src={p.cover} seed={p.name} className="aspect-square w-full" rounded="rounded-2xl" />
                              <div className="absolute left-2 top-2">
                                <BrandIcon id={p.platform} size={24} />
                              </div>
                            </div>
                            <div className="mt-2 truncate pr-9 text-[13px] font-semibold">{p.name}</div>
                            <div className="text-[11px] text-white/55">{tracks(p.count)}</div>
                          </button>
                          <button
                            aria-label={confirmId === p.id ? "Подтвердить удаление" : "Удалить плейлист"}
                            title={confirmId === p.id ? "Нажмите ещё раз, чтобы удалить" : "Удалить плейлист"}
                            onClick={() => (confirmId === p.id ? removePlaylist(p.id) : setConfirmId(p.id))}
                            className={`icon-btn absolute bottom-0 right-0 !h-8 !w-8 ${confirmId === p.id ? "bg-red-500/30 text-red-200" : "opacity-70 sm:opacity-0 sm:group-hover:opacity-100"}`}
                          >
                            <TrashI size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}

                {tab === "added" && (
                  <>
                    <div data-stagger className="mb-3 flex items-center gap-2 rounded-2xl bg-white/[0.07] px-3 py-2">
                      <SearchI size={17} className="shrink-0 text-white/60" />
                      <input
                        value={query}
                        onChange={(e) => onQuery(e.target.value)}
                        placeholder="Найти трек и добавить в плейлист…"
                        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-white/35"
                      />
                      {searching && <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/20 border-t-white" />}
                      {query && (
                        <button className="icon-btn !h-7 !w-7" onClick={() => onQuery("")} aria-label="Очистить">
                          <CloseI size={14} />
                        </button>
                      )}
                    </div>
                    {results ? (
                      results.length ? (
                        <>
                          <div data-stagger className="mb-2 text-[13px] font-bold">
                            Найдено: {results.length}
                          </div>
                          <Rows list={results} onAdd={setAddFor} onLiked={refresh} />
                        </>
                      ) : (
                        <div className="py-6 text-center text-white/55">Ничего не нашлось по «{query}»</div>
                      )
                    ) : (
                      <>
                        <div data-stagger className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="whitespace-nowrap text-[13px] font-bold">Ваши треки</div>
                          <div className="flex items-center gap-2">
                            {data!.added.length > 0 && (
                              <button className="hit whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold text-[var(--accent)]" onClick={() => play(data!.added, 0)}>
                                Слушать всё
                              </button>
                            )}
                            <button className="hit flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-3 py-1 text-[12px] font-semibold text-white/75" onClick={() => useStore.setState({ panel: "import", profileOpen: false })}>
                              <LinkI size={13} /> <span className="hide-sm">Перенести плейлист</span>
                              <span className="show-xs">Перенести</span>
                            </button>
                          </div>
                        </div>
                        {data!.added.length ? (
                          <Rows list={data!.added} onAdd={setAddFor} onLiked={refresh} />
                        ) : (
                          <div className="py-8 text-center text-white/55">
                            Пока пусто. Найдите трек в поле выше и нажмите «＋» — или перенесите плейлист из другого сервиса.
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}

                {tab === "liked" &&
                  (data!.liked.length ? (
                    <>
                      <div data-stagger className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="whitespace-nowrap text-[13px] font-bold">Любимые треки</div>
                        <button className="hit whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold text-[var(--accent)]" onClick={() => play(data!.liked, 0)}>
                          Слушать всё
                        </button>
                      </div>
                      <Rows list={data!.liked} onAdd={setAddFor} onLiked={refresh} />
                    </>
                  ) : (
                    <div className="py-8 text-center text-white/55">Пока пусто — нажмите ♥ у трека, который понравился.</div>
                  ))}
              </>
            )}
          </div>
        </div>
      </Presence>

      {/* ---------- add to playlist ---------- */}
      {open && addFor && (
        <>
          <div className="fixed inset-0 z-[44] bg-black/45" onClick={() => setAddFor(null)} />
          <div className="profile-popover glass-strong fixed left-1/2 top-1/2 z-[45] w-[min(360px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] p-4">
            <div className="flex items-center justify-between">
              <div className="text-[15px] font-bold">Добавить в плейлист</div>
              <button className="icon-btn !h-8 !w-8" onClick={() => setAddFor(null)} aria-label="Закрыть">
                <CloseI size={16} />
              </button>
            </div>
            <div className="mt-0.5 truncate text-[12px] text-white/55">
              {addFor.title} — {addFor.artist}
            </div>
            <div className="scroll-y mt-3 max-h-[36vh] space-y-1">
              {data?.playlists.map((p) => (
                <button key={p.id} onClick={() => addTo(p.id, addFor)} className="hit flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left">
                  <Cover src={p.cover} seed={p.name} className="h-9 w-9 shrink-0" rounded="rounded-lg" />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{p.name}</span>
                  <span className="text-[11px] text-white/50">{p.count}</span>
                </button>
              ))}
              {!data?.playlists.length && <div className="px-1 py-3 text-[12.5px] text-white/55">Плейлистов пока нет — создайте первый ниже.</div>}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createAndAdd();
              }}
              className="mt-3 flex gap-2"
            >
              <input className="ph-input !px-3 !py-2" placeholder="Новый плейлист…" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} />
              <button className="btn-accent shrink-0 !px-4 !py-2" disabled={!newName.trim()}>
                Создать
              </button>
            </form>
          </div>
        </>
      )}
    </>
  );
}
