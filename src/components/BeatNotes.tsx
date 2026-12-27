"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useStore } from "@/lib/store";
import { ytCtl } from "@/lib/ytplayer";
import { tempoFor } from "@/lib/tempo";
import { getAudioLevels } from "@/lib/equalizer";
import { NoteI } from "./icons";

type Note = {
  id: number;
  style: CSSProperties;
  size: number;
};

type BeatState = {
  lastBeat: number;
  ytId: string;
  audioActive: boolean;
  lastEnergy: number;
  averageEnergy: number;
  lastOnset: number;
  onsetCount: number;
  envelope: number;
};

let noteSeq = 0;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const freshState = (ytId = ""): BeatState => ({
  lastBeat: -1,
  ytId,
  audioActive: false,
  lastEnergy: 0,
  averageEnergy: 0,
  lastOnset: 0,
  onsetCount: 0,
  envelope: 0,
});

/**
 * Beat engine: real audio onsets (from the equalizer graph when it runs the same-origin stream)
 * drive a single attack/decay envelope. The YouTube iframe itself cannot be analysed and never
 * gets a second copy of the track, so otherwise the same envelope is driven by the track's
 * BPM/position grid instead of free time.
 */
export default function BeatNotes() {
  const current = useStore((s) => s.current);
  const playing = useStore((s) => s.playing);
  const [notes, setNotes] = useState<Note[]>([]);
  const bpm = tempoFor(current);
  const beatLen = 60 / bpm;
  const state = useRef<BeatState>(freshState());

  useEffect(() => {
    const root = document.documentElement;
    const setBeat = (value: number) => root.style.setProperty("--beat", String(clamp(value, 0, 1)));
    let lastPainted = -1;
    const paint = (value: number) => {
      const next = clamp(value, 0, 1);
      // Avoid invalidating every canvas and glow on each analysis tick when the level is steady.
      if (next === 0 ? lastPainted === 0 : Math.abs(next - lastPainted) < 0.025) return;
      lastPainted = next;
      setBeat(next);
    };
    if (!playing || !current) {
      state.current = freshState();
      paint(0);
      // paused → the light eases to a stop; nothing loaded → only a faint standby lamp stays on
      root.style.setProperty("--lit", current ? "0" : "0.16");
      delete root.dataset.lit;
      return;
    }
    root.style.setProperty("--lit", "1");
    root.dataset.lit = "1";
    if (state.current.ytId !== current.ytId) state.current = freshState(current.ytId);
    const mobile = window.innerWidth < 640;

    const spawn = (downbeat: boolean) => {
      const count = mobile ? 1 : downbeat ? 3 : 2;
      const fresh: Note[] = [];
      for (let i = 0; i < count; i++) {
        const id = ++noteSeq;
        const zone = Math.random();
        let left: number;
        let top: number;
        if (zone < 0.5) {
          left = 4 + Math.random() * 92;
          top = (mobile ? 58 : 76) + Math.random() * 10;
        } else if (zone < 0.75) {
          left = Math.random() < 0.5 ? 2 + Math.random() * 5 : 93 + Math.random() * 5;
          top = 18 + Math.random() * 58;
        } else {
          left = 8 + Math.random() * 84;
          top = 7 + Math.random() * 8;
        }
        fresh.push({
          id,
          size: (mobile ? 15 : 18) + Math.round(Math.random() * 12),
          style: {
            left: `${left}vw`,
            top: `${top}vh`,
            color: `hsl(var(--${Math.random() < 0.5 ? "h" : "h2"}) 100% 74%)`,
            animationDuration: `${Math.min(1.15, beatLen * 2.1)}s`,
            ["--dx" as string]: `${Math.round((Math.random() - 0.5) * 90)}px`,
            ["--rot" as string]: `${Math.round((Math.random() - 0.5) * 56)}deg`,
          },
        });
      }
      setNotes((p) => [...p.slice(-10), ...fresh]);
      for (const n of fresh) {
        setTimeout(() => setNotes((p) => p.filter((x) => x.id !== n.id)), 1250);
      }
    };

    const tick = () => {
      const st = useStore.getState();
      if (!st.playing || !st.current) return;
      if (st.buffering) {
        state.current.envelope *= 0.86;
        paint(state.current.envelope);
        return;
      }
      const levels = getAudioLevels();
      const now = performance.now();

      if (levels) {
        if (!state.current.audioActive) {
          state.current.audioActive = true;
          state.current.lastBeat = -1;
          state.current.lastEnergy = 0;
          state.current.averageEnergy = 0;
          state.current.lastOnset = 0;
          state.current.envelope = 0;
        }
        // Spectral averages stay almost flat on sustained tracks. Time-domain RMS
        // makes the attack of a drum/vocal onset visible instead of pulsing randomly.
        const signal = clamp(levels.rms * 3.4 + levels.energy * 0.12, 0, 1);
        const previous = state.current.lastEnergy;
        const average = state.current.averageEnergy;
        const flux = signal - previous;
        const nextAverage = average ? average * 0.92 + signal * 0.08 : signal;
        state.current.lastEnergy = signal;
        state.current.averageEnergy = nextAverage;
        const threshold = average ? Math.max(0.16, nextAverage * 1.15) : 0.16;
        const onset = now - state.current.lastOnset > 180
          && signal >= threshold
          && flux > Math.max(0.035, nextAverage * 0.18)
          && (previous < threshold || flux > 0.12);
        if (onset) {
          state.current.lastOnset = now;
          state.current.envelope = 1;
          spawn(state.current.onsetCount % 4 === 0);
          state.current.onsetCount++;
        } else {
          // Fast attack, smooth release; no wall-clock sine or repeated GSAP tweens.
          state.current.envelope = Math.max(signal * 0.45, state.current.envelope * 0.86);
        }
        paint(state.current.envelope);
        return;
      }

      state.current.audioActive = false;
      state.current.lastEnergy = 0;
      state.current.averageEnergy = 0;
      state.current.lastOnset = 0;
      // Stream mode and background hand-off do not advance the YouTube clock.
      const t = st.bg || st.streamMode ? st.time : ytCtl.time();
      if (t <= 0.05) {
        state.current.envelope *= 0.86;
        paint(state.current.envelope);
        return;
      }
      const idx = Math.floor(t / beatLen);
      if (idx !== state.current.lastBeat) {
        state.current.lastBeat = idx;
        state.current.envelope = 1;
        spawn(idx % 4 === 0);
      } else {
        state.current.envelope *= 0.86;
      }
      paint(state.current.envelope);
    };

    const id = setInterval(tick, 42);
    return () => {
      clearInterval(id);
      paint(0);
    };
  }, [playing, current, bpm, beatLen]);

  if (!current) return null;
  return (
    <>
      {notes.map((n) => (
        <span key={n.id} className="beat-note" style={n.style} aria-hidden>
          <NoteI size={n.size} />
        </span>
      ))}
    </>
  );
}
