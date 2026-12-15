"use client";
import { useStore } from "@/lib/store";
import { LogoutI, UserI } from "./icons";

export default function TopBar() {
  const user = useStore((s) => s.user);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    useStore.setState({ user: null, liked: {}, playlists: [], likedTracks: [] });
    useStore.getState().showToast("Вы вышли из аккаунта");
  };

  return (
    <div data-intro id="top" className="fixed inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4">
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

      {user ? (
        <div className="glass flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-2">
          <span className="grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold" style={{ background: "linear-gradient(135deg,hsl(var(--h) 95% 60%),hsl(calc(var(--h) + 50) 90% 50%))" }}>
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="hide-sm max-w-[120px] truncate text-[13px] font-semibold">{user.name}</span>
          <button className="icon-btn !h-8 !w-8" onClick={logout} aria-label="Выйти">
            <LogoutI size={16} />
          </button>
        </div>
      ) : (
        <button className="glass hit flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold" onClick={() => useStore.setState({ authOpen: true })}>
          <UserI size={16} /> Войти
        </button>
      )}
    </div>
  );
}
