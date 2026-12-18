"use client";
import { useStore } from "@/lib/store";
import { LyricsI, SlidersI, UserI } from "./icons";

export default function TopBar() {
  const user = useStore((s) => s.user);
  const profileOpen = useStore((s) => s.profileOpen);
  const lyricsOpen = useStore((s) => s.lyricsOpen);
  const panel = useStore((s) => s.panel);
  const setLyrics = useStore((s) => s.setLyrics);

  // z-[29]: above the panel backdrop (z-28) so the profile / login buttons stay clickable while a panel is open
  return (
    <div data-intro id="top" className="fixed inset-x-0 top-0 z-[29] flex items-center justify-between px-5 py-4">
      <div className="flex items-center gap-2.5">
        <svg width="30" height="30" viewBox="0 0 120 120">
          <defs>
            <linearGradient id="tbg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff5fa2" />
              <stop offset="0.55" stopColor="#a65bff" />
              <stop offset="1" stopColor="#35c8ff" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="52" fill="none" stroke="url(#tbg)" strokeWidth="8" />
          <path d="M48 38v44l36-22Z" fill="url(#tbg)" />
        </svg>
        <span className="font-display text-[15px] font-semibold tracking-[0.35em]">AURA</span>
      </div>

      <div className="flex items-center gap-2">
        {/* phones only: the player bar has no room for the subtitles toggle */}
        <span className="show-xs">
          <button
            aria-label="Субтитры"
            className={`glass hit grid h-10 w-10 place-items-center rounded-full ${lyricsOpen ? "text-[var(--accent)]" : "text-white/85"}`}
            style={lyricsOpen ? { boxShadow: "0 0 0 1px var(--accent), 0 0 18px var(--accent-glow)" } : undefined}
            onClick={() => setLyrics(!lyricsOpen)}
          >
            <LyricsI size={18} />
          </button>
        </span>
        <span className="show-xs">
          <button
            aria-label="Эквалайзер"
            className={`glass hit grid h-10 w-10 place-items-center rounded-full ${panel === "equalizer" ? "text-[var(--accent)]" : "text-white/85"}`}
            onClick={() => useStore.getState().setPanel("equalizer")}
          >
            <SlidersI size={18} />
          </button>
        </span>
        {user ? (
          <button
            className="glass hit flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-1.5 sm:pr-3"
            aria-label="Профиль"
            title="Профиль"
            onClick={() => useStore.setState((s) => ({ profileOpen: !s.profileOpen, panel: null, sourceMenu: false }))}
            style={profileOpen ? { boxShadow: "0 0 0 1px var(--accent), 0 0 24px var(--accent-glow)" } : undefined}
          >
            <span className="grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold" style={{ background: "linear-gradient(135deg,hsl(var(--h) 95% 60%),hsl(calc(var(--h) + 50) 90% 50%))" }}>
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="hide-sm max-w-[120px] truncate text-[13px] font-semibold">{user.name}</span>
          </button>
        ) : (
          <button className="glass hit flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold" onClick={() => useStore.setState({ authOpen: true })}>
            <UserI size={16} /> Войти
          </button>
        )}
      </div>
    </div>
  );
}
