"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { Presence } from "./ui";
import { CloseI, MailI } from "./icons";

type Mode = "login" | "register" | "forgot";

export default function AuthModal() {
  const open = useStore((s) => s.authOpen);
  const [mode, setMode] = useState<Mode>("register");
  const [step, setStep] = useState<"form" | "code">("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [resetFlow, setResetFlow] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLInputElement | null)[]>([]);

  const close = () => useStore.setState({ authOpen: false, pendingLike: null });

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (!body.current) return;
    gsap.fromTo(body.current.children, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.05, ease: "power3.out" });
    if (step === "code") setTimeout(() => cells.current[0]?.focus(), 250);
  }, [step, mode]);

  const shake = () => body.current && gsap.fromTo(body.current, { x: -10 }, { x: 0, duration: 0.6, ease: "elastic.out(1,0.3)" });

  const call = async (action: string, payload: Record<string, string>) => {
    const r = await fetch(`/api/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Ошибка");
    return j;
  };

  const afterVerifyNeeded = (j: { devCode?: string; delivered?: boolean }) => {
    setResetFlow(mode === "forgot");
    setDevCode(j.devCode ?? null);
    setDelivered(!!j.delivered);
    setDigits(["", "", "", "", "", ""]);
    setCooldown(30);
    setStep("code");
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const j = await call(mode, { email, password, name });
      if (j.needsVerify) afterVerifyNeeded(j);
      else await finish(j.user);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Ошибка");
      shake();
    } finally {
      setBusy(false);
    }
  };

  const finish = async (user: { id: number; email: string; name: string }) => {
    const pending = useStore.getState().pendingLike; // the heart was tapped before the login
    useStore.setState({ user, authOpen: false, pendingLike: null });
    if (pending) useStore.getState().toggleLike(pending);
    try {
      const j = await (await fetch("/api/bootstrap")).json();
      useStore.setState({ liked: Object.fromEntries((j.likedYt as string[]).map((y) => [y, true])), playlists: j.playlists });
    } catch {}
    useStore.getState().refreshLikes();
    useStore.getState().showToast(`Добро пожаловать, ${user.name}!`);
  };

  const verify = async (code: string) => {
    setErr("");
    setBusy(true);
    try {
      const j = resetFlow ? await call("reset", { email, code, password }) : await call("verify", { email, code });
      await finish(j.user);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Ошибка");
      setDigits(["", "", "", "", "", ""]);
      cells.current[0]?.focus();
      shake();
    } finally {
      setBusy(false);
    }
  };

  const setDigit = (i: number, v: string) => {
    const clean = v.replace(/\D/g, "");
    if (clean.length > 1) {
      const arr = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""].map((_, k) => arr[k] ?? "");
      setDigits(next);
      cells.current[Math.min(arr.length, 5)]?.focus();
      if (arr.length === 6) verify(arr.join(""));
      return;
    }
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < 5) cells.current[i + 1]?.focus();
    if (next.every(Boolean)) verify(next.join(""));
  };

  const resend = async () => {
    setErr("");
    try {
      const j = await call(resetFlow ? "forgot" : "resend", { email });
      setDevCode(j.devCode ?? null);
      setDelivered(!!j.delivered);
      setCooldown(30);
      useStore.getState().showToast("Новый код отправлен");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Ошибка");
    }
  };

  return (
    <>
      {open && <div className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm" onClick={close} />}
      <Presence open={open} origin="center" className="auth-modal fixed left-1/2 top-1/2 z-[61] w-[min(430px,94vw)] -translate-x-1/2 -translate-y-1/2">
        <div className="glass-strong relative overflow-hidden rounded-[32px] p-7" style={{ boxShadow: "0 40px 100px -20px hsl(var(--h) 100% 50% / .45), inset 0 1px 0 rgba(255,255,255,.25)" }}>
          <button className="icon-btn absolute right-4 top-4" onClick={close} aria-label="Закрыть">
            <CloseI size={18} />
          </button>
          <div ref={body}>
            {step === "form" ? (
              <>
                <div className="text-[11px] font-bold uppercase tracking-[0.4em] text-[var(--accent)]">AURA</div>
                <h2 className="font-display mt-2 text-[34px] font-semibold leading-none">{mode === "register" ? "Создать аккаунт" : mode === "forgot" ? "Новый пароль" : "С возвращением"}</h2>
                <p className="mt-2 text-[13px] text-white/55">{mode === "register" ? "Подтвердим почту кодом — и можно переносить плейлисты." : mode === "forgot" ? "Пришлём код на почту — и вы зададите новый пароль." : "Войдите, чтобы вернуться к своей музыке."}</p>

                <div className="mt-5 grid grid-cols-2 rounded-2xl bg-white/[0.07] p-1">
                  {(["register", "login"] as const).map((m) => (
                    <button key={m} type="button" onClick={() => { setMode(m); setErr(""); }} className={`rounded-xl py-2 text-[13px] font-semibold transition-all ${mode === m ? "bg-white text-black" : "text-white/65"}`}>
                      {m === "register" ? "Регистрация" : "Вход"}
                    </button>
                  ))}
                </div>

                <form onSubmit={submitForm} className="mt-4 space-y-3">
                  {mode === "register" && <input className="ph-input" placeholder="Имя" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" />}
                  <input className="ph-input" type="email" placeholder="Почта" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
                  <input className="ph-input" type="password" placeholder={mode === "forgot" ? "Новый пароль (минимум 6 символов)" : "Пароль (минимум 6 символов)"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} />
                  {err && <div className="rounded-xl bg-red-500/15 px-3 py-2 text-[13px] text-red-200">{err}</div>}
                  <button className="btn-accent w-full" disabled={busy}>
                    {busy ? "Секунду…" : mode === "register" ? "Получить код на почту" : mode === "forgot" ? "Получить код" : "Войти"}
                  </button>
                </form>
                {mode === "login" && (
                  <button className="mt-3 w-full text-center text-[12px] text-white/45 hover:text-white/70" onClick={() => { setMode("forgot"); setErr(""); }}>
                    Забыли пароль?
                  </button>
                )}
                {mode === "forgot" && (
                  <button className="mt-3 w-full text-center text-[12px] text-white/45 hover:text-white/70" onClick={() => { setMode("login"); setErr(""); }}>
                    ← Вернуться ко входу
                  </button>
                )}
                <button className="mt-3 w-full text-center text-[12px] text-white/45 hover:text-white/70" onClick={close}>
                  Продолжить без аккаунта
                </button>
              </>
            ) : (
              <>
                <div className="grid h-12 w-12 place-items-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg,hsl(var(--h) 95% 60%),hsl(calc(var(--h) + 50) 90% 50%))" }}>
                  <MailI size={24} />
                </div>
                <h2 className="font-display mt-4 text-[32px] font-semibold leading-none">Введите код</h2>
                <p className="mt-2 text-[13px] text-white/55">
                  {resetFlow ? "Код для смены пароля " : delivered ? "Мы отправили 6-значный код на" : "Код подтверждения для"} <b className="text-white">{email}</b>
                </p>

                {devCode && (
                  <div className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3 text-[12.5px] text-amber-100">
                    Почтовый сервер ещё не подключён (демо-режим), поэтому код показан здесь:
                    <button type="button" className="mt-1 block font-display text-[28px] font-semibold tracking-[0.3em]" onClick={() => setDigit(0, devCode)}>
                      {devCode}
                    </button>
                  </div>
                )}

                <div className="mt-5 flex justify-between gap-2">
                  {digits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        cells.current[i] = el;
                      }}
                      value={d}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      onChange={(e) => setDigit(i, e.target.value)}
                      onKeyDown={(e) => e.key === "Backspace" && !d && i > 0 && cells.current[i - 1]?.focus()}
                      className="ph-input !px-0 text-center font-display !text-[26px] font-semibold"
                      style={{ height: 58 }}
                    />
                  ))}
                </div>
                {err && <div className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-[13px] text-red-200">{err}</div>}
                <button className="btn-accent mt-4 w-full" disabled={busy || digits.some((d) => !d)} onClick={() => verify(digits.join(""))}>
                  {busy ? "Проверяю…" : "Подтвердить"}
                </button>
                <div className="mt-3 flex items-center justify-between text-[12.5px] text-white/55">
                  <button onClick={() => { setStep("form"); setErr(""); }} className="hover:text-white">← Изменить почту</button>
                  <button onClick={resend} disabled={cooldown > 0} className="hover:text-white disabled:opacity-50">
                    {cooldown > 0 ? `Отправить снова (${cooldown})` : "Отправить снова"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </Presence>
    </>
  );
}
