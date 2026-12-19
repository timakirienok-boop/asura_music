"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { useStore } from "@/lib/store";
import { ytCtl } from "@/lib/ytplayer";
import { tempoFor } from "@/lib/tempo";
import { NoteI } from "./icons";

type Note = {
  id: number;
  style: CSSProperties;
  size: number;
};

let noteSeq = 0;

/**
 * Beat engine: pulses the edge glow (--beat) and throws jumping music notes around the
 * player frame — locked to the *actual playback position* of the current track and its
 * real detected BPM, so pulses land on the beat grid instead of free-running.
 * (The YouTube audio itself is cross-origin and cannot be analysed live; the tempo is
 * therefore detected offline from each track's audio — scripts/detect-bpm.mjs.)
 */
export default function BeatNotes() {
  const current = useStore((s) => s.current);
  const playing = useStore((s) => s.playing);
  const [notes, setNotes] = useState<Note[]>([]);
  const bpm = tempoFor(current);
  const beatLen = 60 / bpm;
  const state = useRef({ lastBeat: -1, ytId: "" });

  useEffect(() => {
    const root = document.documentElement;
    if (!playing || !current) {
      state.current.lastBeat = -1;
      gsap.to(root, { "--beat": 0, duration: 0.35, overwrite: "auto" } as gsap.TweenVars);
      return;
    }
    if (state.current.ytId !== current.ytId) {
      state.current = { lastBeat: -1, ytId: current.ytId };
    }
    const mobile = window.innerWidth < 640;

    const spawn = (downbeat: boolean) => {
      const count = mobile ? 1 : downbeat ? 3 : 2;
      const fresh: Note[] = [];
      for (let i = 0; i < count; i++) {
        const id = ++noteSeq;
        // notes jump around the frame: mostly along the bottom edge above the player bar,
        // sometimes up the sides / across the top
        const zone = Math.random();
        let left: number;
        let top: number;
        if (zone < 0.5) {
          left = 4 + Math.random() * 92; // bottom edge, vw
          top = (mobile ? 58 : 76) + Math.random() * 10; // vh — higher on phones, where the bar is two rows tall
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
      // Stream mode and background hand-off do not advance the YouTube clock.
      // Use the store's mirrored playback position so the border keeps beating there too.
      const t = st.bg || st.streamMode ? st.time : ytCtl.time();
      if (t <= 0.05) return;
      const idx = Math.floor(t / beatLen);
      if (idx === state.current.lastBeat) return;
      state.current.lastBeat = idx;
      // glow pulse: instant attack on the beat, decay until the next one
      gsap.fromTo(
        root,
        { "--beat": 1 } as gsap.TweenVars,
        { "--beat": 0, duration: Math.min(0.5, beatLen * 0.92), ease: "power2.out", overwrite: true } as gsap.TweenVars,
      );
      spawn(idx % 4 === 0);
    };

    const id = setInterval(tick, 42);
    return () => {
      clearInterval(id);
      gsap.to(root, { "--beat": 0, duration: 0.3, overwrite: "auto" } as gsap.TweenVars);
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
