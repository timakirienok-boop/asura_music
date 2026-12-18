"use client";
import { useStore } from "@/lib/store";
import { BrandIcon, CheckI } from "./icons";
import { Presence } from "./ui";

const ITEMS = [
  { id: "apple", name: "Apple Music" },
  { id: "spotify", name: "Spotify" },
  { id: "youtube", name: "YouTube Music", current: true },
  { id: "soundcloud", name: "SoundCloud" },
  { id: "yandex", name: "Яндекс Музыка" },
];

export default function SourceMenu() {
  const open = useStore((s) => s.sourceMenu);

  const pick = (id: string) => {
    useStore.setState({ sourceMenu: false, panel: "import", importPlatform: id });
  };

  return (
    <>
      {open && <div className="fixed inset-0 z-[29]" onClick={() => useStore.setState({ sourceMenu: false })} />}
      <Presence open={open} origin="left" className="source-menu fixed bottom-[104px] z-40 w-[280px] max-w-[92vw] sm:bottom-[112px]" style={{ left: "max(8px, calc(50% - min(500px, 47.5vw)))" }}>
        <div className="glass-strong rounded-[26px] p-2">
          <div data-stagger className="px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
            Перенести музыку из
          </div>
          {ITEMS.map((it) => (
            <button
              key={it.id}
              data-stagger
              onClick={() => (it.current ? useStore.setState({ sourceMenu: false, panel: "import", importPlatform: "youtube" }) : pick(it.id))}
              className={`hit flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] font-semibold ${it.current ? "bg-white/15" : ""}`}
            >
              <BrandIcon id={it.id} size={28} />
              <span className="flex-1">{it.name}</span>
              {it.current && <CheckI size={16} />}
            </button>
          ))}
          <div data-stagger className="mx-3 my-1.5 h-px bg-white/15" />
          <button data-stagger onClick={() => pick("auto")} className="hit flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] font-semibold text-white/85">
            <BrandIcon id="auto" size={28} />
            <span className="flex-1">Автоматически</span>
          </button>
        </div>
      </Presence>
    </>
  );
}
