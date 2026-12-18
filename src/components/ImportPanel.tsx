"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import type { Playlist, Track } from "@/lib/types";
import { BrandIcon, CheckI, ClipboardI, CloseI, PlayI } from "./icons";
import { Cover, Presence } from "./ui";

const PLATFORMS = [
  { id: "spotify", name: "Spotify", hint: "https://open.spotify.com/playlist/…" },
  { id: "soundcloud", name: "SoundCloud", hint: "https://soundcloud.com/artist/sets/…" },
  { id: "youtube", name: "YouTube Music", hint: "https://music.youtube.com/playlist?list=…" },
  { id: "apple", name: "Apple Music", hint: "https://music.apple.com/…/playlist/…" },
  { id: "yandex", name: "Яндекс Музыка", hint: "https://music.yandex.ru/album/…/track/…" },
  { id: "auto", name: "Авто", hint: "Вставьте любую ссылку на трек, альбом или плейлист" },
];

type Item = { title: string; artist: string; ok: boolean; cover?: string };

export default function ImportPanel() {
  const open = useStore((s) => s.panel === "import");
  const platform = useStore((s) => s.importPlatform);
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "error">("idle");
  const [err, setErr] = useState("");
  const [meta, setMeta] = useState<{ name: string; platform: string; cover: string; total: number } | null>(null);
  const [prog, setProg] = useState({ done: 0, total: 0 });
  const [items, setItems] = useState<Item[]>([]);
  const [result, setResult] = useState<{ playlist: Playlist; tracks: Track[]; missed: number } | null>(null);
  const [status, setStatus] = useState("");
  const bar = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);

  const cur = PLATFORMS.find((p) => p.id === platform) ?? PLATFORMS[PLATFORMS.length - 1];

  useEffect(() => {
    if (!bar.current) return;
    const frac = prog.total ? prog.done / prog.total : 0;
    gsap.to(bar.current, { scaleX: frac, duration: 0.5, ease: "power3.out" });
  }, [prog]);

  useEffect(() => {
    const el = log.current?.lastElementChild;
    if (el) {
      gsap.fromTo(el, { x: -24, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: "power3.out" });
      log.current!.scrollTop = log.current!.scrollHeight;
    }
  }, [items.length]);

  const reset = () => {
    setPhase("idle");
    setItems([]);
    setResult(null);
    setMeta(null);
    setProg({ done: 0, total: 0 });
    setErr("");
  };

  const start = async () => {
    const st = useStore.getState();
    if (!url.trim()) return;
    if (!st.user) {
      st.showToast("Сначала войдите в аккаунт");
      useStore.setState({ authOpen: true });
      return;
    }
    reset();
    setPhase("running");
    setStatus("Читаю ссылку…");
    try {
      const res = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url.trim() }) });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Ошибка запроса");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "status") setStatus(ev.message);
          else if (ev.type === "meta") {
            setMeta(ev);
            setProg({ done: 0, total: ev.total });
            setStatus(`Ищу полные версии и клипы (${ev.total})…`);
          } else if (ev.type === "progress") {
            setProg({ done: ev.done, total: ev.total });
            setItems((p) => [...p, { title: ev.title, artist: ev.artist, ok: ev.ok, cover: ev.track?.cover }]);
          } else if (ev.type === "done") {
            setResult(ev);
            setPhase("done");
            useStore.setState((s) => ({ playlists: [ev.playlist, ...s.playlists] }));
          } else if (ev.type === "error") throw new Error(ev.message);
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Не удалось импортировать");
      setPhase("error");
    }
  };

  return (
    <Presence open={open} className="panel-import fixed bottom-[104px] left-1/2 z-40 w-[min(720px,95vw)] -translate-x-1/2 sm:bottom-[112px]">
      <div className="glass-strong rounded-[30px] p-5 sm:p-6">
        <div data-stagger className="flex items-start justify-between">
          <div>
            <div className="font-display text-[26px] font-semibold leading-tight">Перенос музыки</div>
            <div className="text-[13px] text-white/55">Вставьте ссылку — мы соберём плейлист из полных треков с клипами.</div>
          </div>
          <button className="icon-btn" onClick={() => useStore.setState({ panel: null })} aria-label="Закрыть">
            <CloseI size={18} />
          </button>
        </div>

        <div data-stagger className="mt-4 flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              onClick={() => useStore.setState({ importPlatform: p.id })}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-all ${platform === p.id ? "border-white/60 bg-white/20" : "border-white/12 bg-white/[0.05] hover:bg-white/10"}`}
            >
              <BrandIcon id={p.id} size={20} />
              {p.name}
            </button>
          ))}
        </div>

        <div data-stagger className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && phase !== "running" && start()}
              placeholder={cur.hint}
              disabled={phase === "running"}
              className="ph-input pr-12"
            />
            <button
              className="icon-btn absolute right-1.5 top-1/2 !h-9 !w-9 -translate-y-1/2"
              aria-label="Вставить"
              onClick={async () => {
                try {
                  setUrl(await navigator.clipboard.readText());
                } catch {}
              }}
            >
              <ClipboardI size={18} />
            </button>
          </div>
          <button className="btn-accent shrink-0" disabled={phase === "running" || !url.trim()} onClick={start}>
            {phase === "running" ? "Переношу…" : "Перенести"}
          </button>
        </div>

        {phase !== "idle" && (
          <div className="mt-5">
            <div className="flex items-center gap-4">
              {meta?.cover ? <Cover src={meta.cover} seed={meta.name} className="h-14 w-14 shrink-0" rounded="rounded-xl" /> : <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-white/10" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 truncate text-[15px] font-semibold">
                  {meta && <BrandIcon id={meta.platform} size={20} />}
                  <span className="truncate">{meta?.name ?? "Подключаюсь…"}</span>
                </div>
                <div className="mt-1 text-[12px] text-white/55">
                  {phase === "running" && status}
                  {phase === "done" && result && `Готово: ${result.playlist.count} из ${result.playlist.count + result.missed} треков${result.missed ? ` (${result.missed} не нашлось)` : ""}`}
                  {phase === "error" && <span className="text-red-300">{err}</span>}
                </div>
                <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-white/12">
                  <div ref={bar} className="h-full origin-left rounded-full" style={{ transform: "scaleX(0)", background: "linear-gradient(90deg,hsl(var(--h) 100% 65%),#fff)", boxShadow: "0 0 14px var(--accent)" }} />
                </div>
              </div>
              <div className="font-display text-[28px] font-extralight tabular-nums">{prog.total ? Math.round((prog.done / prog.total) * 100) : 0}%</div>
            </div>

            {items.length > 0 && (
              <div ref={log} className="scroll-y mt-4 max-h-[26vh] space-y-1">
                {items.map((it, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-1.5 text-[12.5px]">
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${it.ok ? "bg-emerald-400/20 text-emerald-300" : "bg-red-400/20 text-red-300"}`}>{it.ok ? <CheckI size={12} /> : <CloseI size={12} />}</span>
                    <span className="truncate font-medium">{it.title}</span>
                    <span className="truncate text-white/50">{it.artist}</span>
                  </div>
                ))}
              </div>
            )}

            {phase === "done" && result && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="btn-accent flex items-center gap-2"
                  onClick={() => {
                    useStore.getState().play(result.tracks, 0);
                    useStore.setState({ panel: null });
                  }}
                >
                  <PlayI size={16} /> Слушать сейчас
                </button>
                <button className="hit rounded-[14px] border border-white/20 px-5 py-3 font-semibold" onClick={() => useStore.getState().openHome({ kind: "playlist", id: result.playlist.id })}>
                  Открыть плейлист
                </button>
                <button className="hit rounded-[14px] px-4 py-3 text-white/60" onClick={() => { reset(); setUrl(""); }}>
                  Перенести ещё
                </button>
              </div>
            )}
            {phase === "error" && (
              <button className="hit mt-3 rounded-[14px] border border-white/20 px-5 py-2.5 font-semibold" onClick={reset}>
                Попробовать снова
              </button>
            )}
          </div>
        )}
      </div>
    </Presence>
  );
}
