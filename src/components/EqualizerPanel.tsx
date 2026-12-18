"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import {
  applyEqSettings,
  DEFAULT_EQ_SETTINGS,
  disableAudioProcessing,
  enableAudioProcessing,
  EQ_BANDS,
  EQ_PRESETS,
  loadEqSettings,
  saveEqSettings,
  type EqSettings,
} from "@/lib/equalizer";
import { CheckI, CloseI, SlidersI } from "./icons";
import { Presence } from "./ui";

const freqLabel = (frequency: number) => frequency >= 1000 ? `${frequency / 1000} кГц` : `${frequency} Гц`;
const copySettings = (settings: EqSettings): EqSettings => ({ ...settings, bands: [...settings.bands] });

export default function EqualizerPanel() {
  const open = useStore((s) => s.panel === "equalizer");
  const [settings, setSettings] = useState<EqSettings>(() => loadEqSettings());
  const [processing, setProcessing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const update = (next: EqSettings) => {
    setSettings(next);
    saveEqSettings(next);
    if (processing) applyEqSettings(next);
    setError("");
  };

  const choosePreset = (id: string) => {
    const preset = EQ_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    update({ bands: [...preset.bands], preamp: preset.preamp, preset: preset.id });
  };

  const toggleProcessing = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    if (processing) {
      disableAudioProcessing();
      setProcessing(false);
      setBusy(false);
      return;
    }
    const ok = await enableAudioProcessing(settings);
    if (ok) {
      applyEqSettings(settings);
      setProcessing(true);
    } else {
      setError("Не удалось включить Web Audio для этого потока. Пресеты сохранены; попробуйте включить обработку во время проигрывания аудиоверсии.");
    }
    setBusy(false);
  };

  const reset = () => update(copySettings(DEFAULT_EQ_SETTINGS));
  const save = () => {
    saveEqSettings(settings);
    useStore.getState().showToast("Настройки эквалайзера сохранены");
  };

  return (
    <Presence open={open} className="panel-equalizer fixed bottom-[104px] left-1/2 z-40 w-[min(720px,95vw)] -translate-x-1/2 sm:bottom-[112px]">
      <div className="glass-strong max-h-[72vh] overflow-y-auto rounded-[30px] p-5 sm:p-6 scroll-y">
        <div data-stagger className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-display text-[26px] font-semibold leading-tight"><SlidersI size={23} className="text-[var(--accent)]" /> Эквалайзер</div>
            <div className="mt-1 text-[13px] text-white/55">Настройте звук под себя и сохраните пресет</div>
          </div>
          <button className="icon-btn" onClick={() => useStore.setState({ panel: null })} aria-label="Закрыть"><CloseI size={18} /></button>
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

        <div data-stagger className="mt-5 rounded-[22px] border border-white/10 bg-black/15 p-3 sm:p-4">
          <div className="eq-config-grid">
            {settings.bands.map((gain, i) => (
              <label key={EQ_BANDS[i]} className="flex min-w-0 flex-col items-center gap-2 text-center">
                <span className={`text-[11px] font-semibold tabular-nums ${gain === 0 ? "text-white/45" : "text-[var(--accent)]"}`}>{gain > 0 ? "+" : ""}{gain} дБ</span>
                <input
                  aria-label={`Частота ${freqLabel(EQ_BANDS[i])}`}
                  className="eq-band-slider"
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={gain}
                  onChange={(e) => {
                    const bands = [...settings.bands];
                    bands[i] = Number(e.target.value);
                    update({ ...settings, bands, preset: "custom" });
                  }}
                />
                <span className="text-[10px] leading-tight text-white/40">{freqLabel(EQ_BANDS[i])}</span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3">
            <span className="w-16 shrink-0 text-[11px] font-semibold text-white/50">Преамп</span>
            <input
              aria-label="Преамп"
              type="range"
              min={-6}
              max={6}
              step={0.5}
              value={settings.preamp}
              onChange={(e) => update({ ...settings, preamp: Number(e.target.value), preset: "custom" })}
              className="vol flex-1"
              style={{ ["--p" as string]: `${((settings.preamp + 6) / 12) * 100}%` }}
            />
            <span className="w-12 text-right text-[11px] tabular-nums text-white/60">{settings.preamp > 0 ? "+" : ""}{settings.preamp} дБ</span>
          </div>
        </div>

        <div data-stagger className="mt-4 flex flex-wrap items-center gap-3">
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
            {busy ? "Включаю…" : processing ? "Обработка звука включена" : "Включить обработку звука"}
          </button>
          <button className="hit rounded-[14px] border border-white/15 px-4 py-2.5 text-[13px] font-semibold text-white/70" onClick={save}>Сохранить</button>
        </div>
        {error && <div data-stagger className="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-[12px] leading-relaxed text-red-200">{error}</div>}
        <p data-stagger className="mt-3 text-[11px] leading-relaxed text-white/40">
          Web Audio обрабатывает обычный аудиопоток плеера. YouTube и SoundCloud iframe не дают доступ к звуку для эквалайзера — в них настройки сохраняются, но реальная обработка недоступна.
        </p>
      </div>
    </Presence>
  );
}
