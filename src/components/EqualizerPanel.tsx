"use client";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useStore } from "@/lib/store";
import { activateEqualizerForCurrent } from "@/lib/equalizerPlayer";
import {
  applyEqSettings,
  DEFAULT_EQ_SETTINGS,
  disableAudioProcessing,
  EQ_BANDS,
  EQ_PRESETS,
  loadEqSettings,
  previewEqualizer,
  saveEqSettings,
  type EqSettings,
} from "@/lib/equalizer";
import { CheckI, CloseI, PlayI, SlidersI } from "./icons";
import { Presence } from "./ui";

const freqLabel = (frequency: number) => frequency >= 1000 ? `${frequency / 1000} кГц` : `${frequency} Гц`;
const copySettings = (settings: EqSettings): EqSettings => ({ ...settings, bands: [...settings.bands] });
const rangeStyle = (value: number, min: number, max: number): CSSProperties => ({
  "--eq-p": `${((value - min) / (max - min)) * 100}%`,
} as CSSProperties);

export default function EqualizerPanel() {
  const open = useStore((s) => s.panel === "equalizer");
  const currentId = useStore((s) => s.current?.ytId);
  const streamMode = useStore((s) => s.streamMode);
  const streamKind = useStore((s) => s.streamKind);
  const bg = useStore((s) => s.bg);
  const processing = useStore((s) => s.eqProcessing);
  const [settings, setSettings] = useState<EqSettings>(() => loadEqSettings());
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const settingsRef = useRef(settings);
  const activatingRef = useRef(false);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
    applyEqSettings(settings);
  }, [settings]);

  useEffect(() => () => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
  }, []);

  const activate = useCallback(async () => {
    if (activatingRef.current) return;
    activatingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await activateEqualizerForCurrent(settingsRef.current);
      if (result === "active") {
        applyEqSettings(settingsRef.current);
        useStore.setState({ eqProcessing: true });
        useStore.getState().showToast("Эквалайзер включён — настройки применяются к аудиопотоку");
      } else {
        useStore.setState({ eqProcessing: false });
        setError(result === "unavailable"
          ? "Для текущего трека не найден обычный аудиопоток. YouTube и SoundCloud iframe обрабатывать нельзя — попробуйте «Тест звука» или другой трек."
          : "Не удалось запустить Web Audio. Начните воспроизведение нажатием и попробуйте включить эквалайзер ещё раз.");
      }
    } catch {
      useStore.setState({ eqProcessing: false });
      setError("Не удалось включить эквалайзер. Попробуйте ещё раз после начала воспроизведения.");
    } finally {
      activatingRef.current = false;
      setBusy(false);
    }
  }, []);

  // Keep an enabled EQ on the actual sound source when the listener changes tracks.
  useEffect(() => {
    if (!processing || busy || activatingRef.current || !currentId || bg || (streamMode && streamKind === "audio")) return;
    void activate();
  }, [processing, busy, currentId, streamMode, streamKind, bg, activate]);

  const update = (next: EqSettings) => {
    settingsRef.current = next;
    setSettings(next);
    saveEqSettings(next);
    // Apply immediately, even before React finishes the next render.
    applyEqSettings(next);
    setError("");
  };

  const choosePreset = (id: string) => {
    const preset = EQ_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    update({ bands: [...preset.bands], preamp: preset.preamp, preset: preset.id });
    if (!processing) void activate();
  };

  const beginAdjustment = () => {
    if (!processing && !busy) void activate();
  };

  const toggleProcessing = async () => {
    if (busy) return;
    if (processing) {
      disableAudioProcessing();
      useStore.setState({ eqProcessing: false });
      setError("");
      return;
    }
    await activate();
  };

  const preview = async () => {
    if (previewing) return;
    setPreviewing(true);
    setError("");
    const ok = await previewEqualizer(settings);
    if (!ok) setError("Не удалось запустить тестовый звук. Нажмите на кнопку ещё раз после взаимодействия со страницей.");
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => setPreviewing(false), 2200);
  };

  const reset = () => update(copySettings(DEFAULT_EQ_SETTINGS));
  const save = () => {
    saveEqSettings(settings);
    useStore.getState().showToast("Настройки эквалайзера сохранены");
  };

  const audioSource = bg || (streamMode && streamKind === "audio");
  const statusText = busy
    ? "Подключаю аудиопоток и Web Audio…"
    : processing
      ? audioSource ? "Web Audio активен — изменения слышны" : "Эквалайзер включён для аудиопотоков"
      : "Эквалайзер выключен";

  return (
    <Presence open={open} className="panel-equalizer fixed bottom-[104px] left-1/2 z-40 w-[min(760px,95vw)] -translate-x-1/2 sm:bottom-[112px]">
      <div className="glass-strong max-h-[72vh] overflow-y-auto rounded-[30px] p-5 sm:p-6 scroll-y">
        <div data-stagger className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-display text-[26px] font-semibold leading-tight"><SlidersI size={23} className="text-[var(--accent)]" /> Эквалайзер</div>
            <div className="mt-1 text-[13px] text-white/55">Ползунки применяются к звуку сразу после включения</div>
          </div>
          <button className="icon-btn" onClick={() => useStore.setState({ panel: null })} aria-label="Закрыть"><CloseI size={18} /></button>
        </div>

        <div data-stagger className="mt-4 flex items-center gap-2 text-[11px] font-medium text-white/50" role="status">
          <span className={`h-2 w-2 shrink-0 rounded-full ${processing ? "bg-emerald-400 shadow-[0_0_10px_#34d399]" : "bg-white/25"}`} />
          {statusText}
        </div>

        <div data-stagger className="mt-5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-white/40">Пресеты</div>
          <div className="flex flex-wrap gap-2">
            {EQ_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => choosePreset(preset.id)}
                className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-all ${settings.preset === preset.id ? "border-[var(--accent)] bg-[var(--accent-soft)] text-white" : "border-white/12 bg-white/[0.05] text-white/65 hover:bg-white/10"}`}
              >
                {settings.preset === preset.id && <CheckI size={12} className="mr-1 inline" />}{preset.name}
              </button>
            ))}
            <button onClick={reset} className="rounded-full border border-white/12 px-3 py-1.5 text-[12px] font-semibold text-white/50 hover:bg-white/10">Сбросить</button>
          </div>
        </div>

        <div data-stagger className="mt-5 rounded-[22px] border border-white/10 bg-black/15 p-4 sm:p-5">
          <div className="eq-config-grid">
            {settings.bands.map((gain, i) => (
              <div key={EQ_BANDS[i]} className="eq-band-row">
                <span className="eq-band-name">{freqLabel(EQ_BANDS[i])}</span>
                <input
                  aria-label={`Частота ${freqLabel(EQ_BANDS[i])}`}
                  className="eq-band-slider"
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={gain}
                  style={rangeStyle(gain, -12, 12)}
                  onPointerDown={beginAdjustment}
                  onKeyDown={(e) => { if (e.key.startsWith("Arrow")) beginAdjustment(); }}
                  onChange={(e) => {
                    const bands = [...settings.bands];
                    bands[i] = Number(e.target.value);
                    update({ ...settings, bands, preset: "custom" });
                  }}
                />
                <span className={`eq-band-value ${gain === 0 ? "text-white/45" : ""}`} style={{ color: gain === 0 ? undefined : "var(--accent)" }}>{gain > 0 ? "+" : ""}{gain} дБ</span>
              </div>
            ))}
          </div>
          <div className="eq-preamp-row">
            <span className="eq-band-name">Преамп</span>
            <input
              aria-label="Преамп"
              type="range"
              min={-6}
              max={6}
              step={0.5}
              value={settings.preamp}
              style={rangeStyle(settings.preamp, -6, 6)}
              onPointerDown={beginAdjustment}
              onKeyDown={(e) => { if (e.key.startsWith("Arrow")) beginAdjustment(); }}
              onChange={(e) => update({ ...settings, preamp: Number(e.target.value), preset: "custom" })}
              className="eq-band-slider"
            />
            <span className="eq-band-value text-white/60">{settings.preamp > 0 ? "+" : ""}{settings.preamp} дБ</span>
          </div>
        </div>

        <div data-stagger className="mt-4 flex flex-wrap items-center gap-2">
          <button
            role="switch"
            aria-checked={processing}
            disabled={busy}
            onClick={toggleProcessing}
            className={`flex items-center gap-2 rounded-[14px] border px-4 py-2.5 text-[13px] font-semibold transition-all ${processing ? "border-[var(--accent)] bg-[var(--accent-soft)] text-white" : "border-white/15 bg-white/[0.05] text-white/65"}`}
          >
            <span className={`relative h-5 w-9 rounded-full transition-colors ${processing ? "bg-[var(--accent)]" : "bg-white/20"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${processing ? "left-[18px]" : "left-0.5"}`} />
            </span>
            {busy ? "Подключаю…" : processing ? "Эквалайзер включён" : "Включить эквалайзер"}
          </button>
          <button className="hit flex items-center gap-2 rounded-[14px] border border-white/15 px-4 py-2.5 text-[13px] font-semibold text-white/70 disabled:opacity-50" onClick={preview} disabled={previewing}>
            <PlayI size={14} /> {previewing ? "Играет тест…" : "Тест звука"}
          </button>
          <button className="hit rounded-[14px] border border-white/15 px-4 py-2.5 text-[13px] font-semibold text-white/70" onClick={save}>Сохранить</button>
        </div>
        {error && <div data-stagger className="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-[12px] leading-relaxed text-red-200">{error}</div>}
        <p data-stagger className="mt-3 text-[11px] leading-relaxed text-white/40">
          При включении плеер попытается переключить текущий трек на обычную аудиоверсию. YouTube и SoundCloud iframe сами по себе обрабатываться не могут. Если аудиоверсии нет, «Тест звука» проиграет короткий шум с текущими настройками эквалайзера.
        </p>
      </div>
    </Presence>
  );
}
